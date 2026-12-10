import { Ionicons } from "@expo/vector-icons";
import { RouteProp, useNavigation, usePreventRemove, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Image } from "expo-image";
import { SafeAreaView } from "react-native-safe-area-context";
import AsanaSearchModal from "../../components/AsanaSearchModal";
import { AlertDialog } from "../../components/ui/AlertDialog";
import { Button } from "../../components/ui/Button";
import { DetailHeader } from "../../components/ui/DetailHeader";
import { SectionLabel } from "../../components/ui/SectionLabel";
import { COLORS } from "../../constants/Colors";
import { useAuth } from "../../hooks/useAuth";
import { Asana } from "../../lib/api/asanas";
import { recordsAPI } from "../../lib/api/records";
import { storageAPI } from "../../lib/api/storage";
import { RootStackParamList } from "../../navigation/types";
import { useAuthStore } from "../../stores/authStore";
import { RecordFormData } from "../../types/record";
import { kstToday, pickedDateString, shortDate } from "../../lib/utils/date";
import SimpleDatePicker from "../../components/SimpleDatePicker";
import { useNotification } from "../../contexts/NotificationContext";
import { CardCollectOverlay, type CollectedInfo } from "../../components/record/CardCollectOverlay";
import { Chip } from "../../components/ui/Chip";
import { useAllRecords } from "../../hooks/useDashboard";
import { getAsanaThumbnailSource } from "../../lib/asanaImages";
import { CARD_MEMO_MIN, cardErrorMessage, collectCards, openCardDates } from "../../lib/cards";
import { FONT } from "../../constants/Typography";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

interface NewRecordScreenProps {
  onClose?: () => void;
}

export default function NewRecordScreen({ onClose }: NewRecordScreenProps) {
  const navigation = useNavigation<NavigationProp>();
  const { isAuthenticated } = useAuth();
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);
  const route = useRoute<RouteProp<RootStackParamList, "NewRecord">>();
  // 두 가지로 쓴다.
  //  - card:   오늘의 카드. 아사나 한 장을 고르고 그 아사나에 대한 생각을 쓴다. 하루에 한 장.
  //  - record: 오늘의 기록. 수련한 아사나 여러 개와 메모. 날짜는 자유롭고 카드로 세지 않는다.
  const mode: "card" | "record" = route.params?.mode ?? "card";
  const isCard = mode === "card";
  // 이미 쓴 것 고치기.
  //  - 카드: 카드(아사나)와 날짜는 그대로 두고 글과 사진만 고친다
  //  - 기록: 날짜, 아사나, 글, 사진 모두 고칠 수 있다
  const editRecord = route.params?.editRecord ?? null;
  const isEdit = !!editRecord;
  const editDay = String(editRecord?.practice_date || editRecord?.date || "").slice(0, 10);
  const [recordDate, setRecordDate] = useState(
    // 한낮으로 잡아 시간대 때문에 날짜가 하루 밀리지 않게 한다
    !isCard && editDay ? new Date(`${editDay}T12:00:00`) : new Date(),
  );
  const { showSnackbar } = useNotification();
  const [cardAsana, setCardAsana] = useState<Asana | null>(
    (editRecord?.card_asana as Asana | undefined) ?? null,
  );
  const [cardPickerVisible, setCardPickerVisible] = useState(false);
  const [collected, setCollected] = useState<CollectedInfo | null>(null);
  // 카드를 쓸 수 있는 날은 오늘과 어제 중 아직 비어 있는 날
  const { data: myRecords } = useAllRecords(user?.id);
  const openDates = useMemo(() => openCardDates(myRecords ?? []), [myRecords]);
  const myCards = useMemo(() => collectCards(myRecords ?? []), [myRecords]);
  const collectedIds = useMemo(() => new Set(myCards.map((c) => c.asanaId)), [myCards]);
  const [dateChoice, setDateChoice] = useState<string | null>(isEdit ? editDay : null);
  useEffect(() => {
    if (isEdit) return;
    // 고른 날짜가 없거나 더는 쓸 수 없는 날이면 쓸 수 있는 첫 날로
    if (!dateChoice || !openDates.includes(dateChoice)) setDateChoice(openDates[0] ?? null);
  }, [openDates, dateChoice, isEdit]);
  const today = kstToday();
  // 함께 수련한 다른 아사나 (선택)
  // 기록을 고칠 때는 그 기록의 아사나로 시작한다
  const editAsanas: Asana[] = useMemo(
    () =>
      !isCard && Array.isArray(editRecord?.asanas)
        ? editRecord.asanas.filter((a: any) => a && typeof a === "object" && a.id)
        : [],
    [isCard, editRecord],
  );
  const [selectedAsanas, setSelectedAsanas] = useState<Asana[]>(editAsanas);
  const [memo, setMemo] = useState<string>(editRecord?.memo ?? "");
  const [searchModalVisible, setSearchModalVisible] = useState(false);
  const [photos, setPhotos] = useState<string[]>(
    Array.isArray(editRecord?.photos) ? editRecord.photos : [],
  );
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const MAX_PHOTOS = 6;
  const handleAddPhotos = async () => {
    if (!user?.id) return;
    if (photos.length >= MAX_PHOTOS) {
      Alert.alert("알림", `최대 ${MAX_PHOTOS}장까지 첨부할 수 있어요.`);
      return;
    }
    setUploadingPhoto(true);
    try {
      const remaining = MAX_PHOTOS - photos.length;
      const result = await storageAPI.uploadRecordPhotos(user.id, remaining);
      if (result.success && result.urls) {
        setPhotos((prev) => [...prev, ...result.urls!]);
      } else if (!result.canceled && result.message) {
        Alert.alert("업로드 실패", result.message);
      }
    } finally {
      setUploadingPhoto(false);
    }
  };
  const handleRemovePhoto = (url: string) => {
    setPhotos((prev) => prev.filter((p) => p !== url));
    // best-effort delete from storage
    storageAPI.deleteRecordPhoto(url).catch(() => undefined);
  };

  // 아사나 선택 해제
  const handleAsanaRemove = (asanaId: string) => {
    setSelectedAsanas((prev) => prev.filter((asana) => asana.id !== asanaId));
  };

  // 모달에서 선택된 아사나 처리
  const handleAsanaSelect = (newAsanas: Asana[]) => {
    const totalCount = selectedAsanas.length + newAsanas.length;
    if (totalCount > 20) {
      Alert.alert("알림", "최대 20개의 아사나만 선택할 수 있습니다.");
      return;
    }
    setSelectedAsanas((prev) => [...prev, ...newAsanas]);
  };


  // 쓰던 내용이 있으면 나가기 전에 묻는다 (뒤로 버튼, 스와이프 모두). 저장을 마치고 나갈 때는 묻지 않는다.
  const leavingRef = useRef(false);
  const dirty = isEdit
    ? memo !== (editRecord?.memo ?? "") ||
      JSON.stringify(photos) !== JSON.stringify(Array.isArray(editRecord?.photos) ? editRecord.photos : []) ||
      (!isCard &&
        (pickedDateString(recordDate) !== editDay ||
          selectedAsanas.map((a) => a.id).join() !== editAsanas.map((a) => a.id).join()))
    : memo.trim().length > 0 || photos.length > 0 || (isCard ? !!cardAsana : selectedAsanas.length > 0);
  usePreventRemove(dirty, ({ data }) => {
    if (leavingRef.current) {
      navigation.dispatch(data.action);
      return;
    }
    Alert.alert("저장하지 않고 나갈까요?", "쓰던 내용이 사라져요.", [
      { text: "계속 쓰기", style: "cancel" },
      {
        text: "나가기",
        style: "destructive",
        onPress: () => {
          leavingRef.current = true;
          navigation.dispatch(data.action);
        },
      },
    ]);
  });

  // 닫기 핸들러
  const handleClose = () => {
    if (onClose) {
      onClose();
      return;
    }

    // 스택 화면으로 사용되는 경우 기본 goBack
    navigation.goBack();
  };

  // 오늘의 기록 저장 (카드 없이)
  const saveRecordOnly = async () => {
    if (selectedAsanas.length === 0) {
      Alert.alert("알림", "수련한 아사나를 1개 이상 골라 주세요.");
      return;
    }
    try {
      setLoading(true);
      const fallbackTitle =
        selectedAsanas.length === 1
          ? selectedAsanas[0].sanskrit_name_kr
          : `${selectedAsanas[0].sanskrit_name_kr} 외 ${selectedAsanas.length - 1}개`;
      const form = {
        title: memo.trim() || fallbackTitle,
        asanas: selectedAsanas.map((a) => a.id),
        memo: memo.trim(),
        photos,
        date: pickedDateString(recordDate),
      };
      if (isEdit && editRecord) {
        const updated = await recordsAPI.updateRecord(editRecord.id, form, user?.id);
        if (!updated.success) {
          Alert.alert("오류", updated.message || "기록을 수정하지 못했어요.");
          return;
        }
        queryClient.invalidateQueries({ queryKey: ["allRecords"] });
        queryClient.invalidateQueries({ queryKey: ["recentRecords"] });
        showSnackbar("수련 기록을 수정했어요.", "success");
        leavingRef.current = true;
        // 상세 화면으로 돌아가면서 고친 내용을 넘긴다
        navigation.popTo("RecordDetail", {
          record: {
            ...editRecord,
            ...((updated.data as object | undefined) ?? {}),
            memo: form.memo,
            photos,
            date: form.date,
            practice_date: form.date,
            asanas: selectedAsanas,
          },
        });
        return;
      }
      const result = await recordsAPI.createRecord(form, user?.id);
      if (result.success) {
        queryClient.invalidateQueries({ queryKey: ["allRecords"] });
        showSnackbar("수련 기록을 저장했어요.", "success");
        leavingRef.current = true;
        handleClose();
      } else {
        Alert.alert("오류", result.message || "기록 저장에 실패했습니다.");
      }
    } catch {
      Alert.alert("오류", "기록 저장 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  };

  // 카드 글 고치기 저장: 카드와 날짜는 건드리지 않는다
  const saveCardEdit = async () => {
    if (!editRecord || !cardAsana) return;
    if (memo.trim().length < CARD_MEMO_MIN) {
      Alert.alert("알림", `이 아사나에 대한 생각을 ${CARD_MEMO_MIN}자 이상 써 주세요.`);
      return;
    }
    try {
      setLoading(true);
      const result = await recordsAPI.updateRecord(
        editRecord.id,
        {
          title: memo.trim() || cardAsana.sanskrit_name_kr,
          asanas: [cardAsana.id],
          memo: memo.trim(),
          photos,
          date: editDay,
        },
        user?.id,
      );
      if (result.success) {
        queryClient.invalidateQueries({ queryKey: ["allRecords"] });
        queryClient.invalidateQueries({ queryKey: ["recentRecords"] });
        showSnackbar("카드 글을 수정했어요.", "success");
        leavingRef.current = true;
        navigation.goBack();
      } else {
        Alert.alert("오류", cardErrorMessage(result.message) ?? result.message ?? "저장하지 못했어요.");
      }
    } catch {
      Alert.alert("오류", "저장 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  };

  // 카드 글에서 모자란 글자 수
  const memoLeft = Math.max(0, CARD_MEMO_MIN - memo.trim().length);

  // 저장
  const handleSave = async () => {
    // 로그인 체크
    if (!isAuthenticated) {
      AlertDialog.login(
        () => navigation.navigate("Auth" as never),
        () => {} // 취소 시 아무것도 하지 않음
      );
      return;
    }

    if (!isCard) {
      await saveRecordOnly();
      return;
    }

    if (isEdit) {
      await saveCardEdit();
      return;
    }

    if (!dateChoice) {
      Alert.alert("알림", "오늘과 어제의 카드를 이미 모았어요. 내일 다시 써 주세요.");
      return;
    }
    if (!cardAsana) {
      Alert.alert("알림", "오늘의 카드를 한 장 골라 주세요.");
      return;
    }
    if (memo.trim().length < CARD_MEMO_MIN) {
      Alert.alert("알림", `이 아사나에 대한 생각을 ${CARD_MEMO_MIN}자 이상 써 주세요.`);
      return;
    }

    try {
      setLoading(true);

      const fallbackTitle = cardAsana.sanskrit_name_kr;

      const recordData: RecordFormData = {
        title: memo.trim() || fallbackTitle,
        asanas: [cardAsana.id],
        card_asana_id: cardAsana.id,
        memo: memo.trim(),
        photos,
        date: dateChoice,
      };

      const result = await recordsAPI.createRecord(recordData, user?.id);

      if (result.success) {
        // 성공 시 스낵바 표시

        // React Query 캐시 무효화: 홈 탭/프로필/기록 관련 데이터 새로고침
        queryClient.invalidateQueries({ queryKey: ["feedRecords"] });
        queryClient.invalidateQueries({ queryKey: ["todayRecords"] });
        queryClient.invalidateQueries({ queryKey: ["recentRecords"] });
        queryClient.invalidateQueries({ queryKey: ["allRecords"] });

        // 카드로 쓴 글에는 AI 한마디를 받지 않는다

        // 카드를 모으는 장면을 보여 주고, 장면이 끝나면 화면을 닫는다
        leavingRef.current = true;
        setCollected({
          nameKr: cardAsana.sanskrit_name_kr,
          nameEn: cardAsana.sanskrit_name_en,
          imageNumber: cardAsana.image_number,
          // 글 한 편이 카드 한 장: 같은 아사나로 또 써도 장수가 는다
          count: myCards.length + 1,
          isNew: true,
        });
      } else {
        Alert.alert("오류", result.message || "기록 저장에 실패했습니다.");
      }
    } catch {
      Alert.alert("오류", "기록 저장 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <DetailHeader title={isEdit ? (isCard ? "카드 글 수정" : "기록 수정") : isCard ? "오늘의 카드" : "수련 기록"} serif={false} onBack={handleClose} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}
      >
        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {isCard ? (
            <>
          {/* 오늘의 카드 (필수): 하루에 한 장 */}
        <View style={styles.section}>
          <SectionLabel>{isEdit ? `${shortDate(editDay)}의 카드` : "오늘의 카드"}</SectionLabel>
          {isEdit && cardAsana ? (
            <View style={styles.cardPick}>
              <View style={styles.cardThumb}>
                {getAsanaThumbnailSource(cardAsana.image_number) ? (
                  <Image
                    source={getAsanaThumbnailSource(cardAsana.image_number)}
                    style={styles.cardThumbImg}
                    contentFit="contain"
                  />
                ) : null}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardName}>{cardAsana.sanskrit_name_kr}</Text>
                <Text style={styles.cardSub}>카드와 날짜는 그대로 두고 글과 사진만 수정해요.</Text>
              </View>
            </View>
          ) : openDates.length === 0 ? (
            <Text style={styles.cardNotice}>
              오늘과 어제의 카드를 이미 모았어요. 내일 새 카드를 모을 수 있어요.
            </Text>
          ) : (
            <>
              {openDates.length > 1 ? (
                <View style={styles.dateChips}>
                  {openDates.map((d) => (
                    <Chip
                      key={d}
                      label={d === today ? "오늘" : "어제"}
                      size="sm"
                      active={dateChoice === d}
                      onPress={() => setDateChoice(d)}
                    />
                  ))}
                </View>
              ) : dateChoice && dateChoice !== today ? (
                <Text style={styles.cardNotice}>
                  오늘 카드는 이미 모았어요. 어제 날짜로 한 장 더 쓸 수 있어요.
                </Text>
              ) : null}

              {cardAsana ? (
                <TouchableOpacity
                  style={styles.cardPick}
                  onPress={() => setCardPickerVisible(true)}
                  activeOpacity={0.8}
                >
                  <View style={styles.cardThumb}>
                    {getAsanaThumbnailSource(cardAsana.image_number) ? (
                      <Image
                        source={getAsanaThumbnailSource(cardAsana.image_number)}
                        style={styles.cardThumbImg}
                        contentFit="contain"
                      />
                    ) : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardName}>{cardAsana.sanskrit_name_kr}</Text>
                    <Text style={styles.cardSub}>
                      {collectedIds.has(cardAsana.id)
                        ? "전에도 모은 아사나예요. 한 장 더 모여요."
                        : "새 카드예요."}
                    </Text>
                  </View>
                  <Text style={styles.cardChange}>바꾸기</Text>
                </TouchableOpacity>
              ) : (
                <Button
                  title="카드 고르기"
                  size="medium"
                  onPress={() => setCardPickerVisible(true)}
                  style={{ alignSelf: "flex-start" }}
                />
              )}
            </>
          )}
        </View>

        {/* 이 아사나에 대한 생각 (필수) */}
        <View style={styles.section}>
          <SectionLabel>이 아사나에 대한 생각</SectionLabel>
          <TextInput
            style={styles.memoInput}
            placeholder={
              cardAsana
                ? `${cardAsana.sanskrit_name_kr}를 하며 알게 된 것, 느낀 것을 적어 보세요.`
                : "카드를 고르고, 그 아사나를 하며 알게 된 것을 적어 보세요."
            }
            placeholderTextColor={COLORS.textMuted}
            value={memo}
            onChangeText={setMemo}
            multiline
            maxLength={500}
            textAlignVertical="top"
          />
          <Text style={styles.characterCount}>
            {memo.trim().length < CARD_MEMO_MIN
              ? `${CARD_MEMO_MIN}자 이상 (${memo.trim().length}/${CARD_MEMO_MIN})`
              : `${memo.length}/500`}
          </Text>
        </View>

            </>
          ) : (
            <>
              {/* 수련 날짜: 대부분 오늘이라 작은 한 줄로 */}
              <View style={styles.section}>
                <SimpleDatePicker selectedDate={recordDate} onDateChange={setRecordDate} compact />
              </View>

              {/* 수련한 아사나 (필수) */}
              <View style={styles.section}>
                <SectionLabel
                  trailing={
                    <Text style={styles.asanaCount}>{selectedAsanas.length}/20</Text>
                  }
                >
                  수련한 아사나
                </SectionLabel>
                <PickedAsanaGrid
                  asanas={selectedAsanas}
                  onRemove={handleAsanaRemove}
                  onAdd={() => setSearchModalVisible(true)}
                  canAdd={selectedAsanas.length < 20}
                />
              </View>

              {/* 메모 (선택) */}
              <View style={styles.section}>
                <SectionLabel>메모 (선택)</SectionLabel>
                <TextInput
                  style={[styles.memoInput, { minHeight: 140 }]}
                  placeholder="오늘 수련에서 느낀 점을 자유롭게 적어 보세요."
                  placeholderTextColor={COLORS.textMuted}
                  value={memo}
                  onChangeText={setMemo}
                  multiline
                  maxLength={500}
                  textAlignVertical="top"
                />
                {/* 글자 수는 끝이 가까울 때만 */}
                {memo.length >= 400 ? (
                  <Text style={styles.characterCount}>{memo.length}/500</Text>
                ) : null}
              </View>
            </>
          )}

        {/* 사진 첨부 (선택) */}
        <View style={styles.section}>
          <SectionLabel>
            사진 (선택) {photos.length}/{MAX_PHOTOS}
          </SectionLabel>
          <View style={styles.photoGrid}>
            {photos.map((url) => (
              <View key={url} style={styles.photoItem}>
                <Image source={{ uri: url }} style={styles.photoImg} contentFit="cover" />
                <TouchableOpacity
                  style={styles.photoRemoveBtn}
                  onPress={() => handleRemovePhoto(url)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close" size={12} color={COLORS.white} />
                </TouchableOpacity>
              </View>
            ))}
            {photos.length < MAX_PHOTOS ? (
              <TouchableOpacity
                style={[styles.photoItem, styles.photoAdd]}
                onPress={handleAddPhotos}
                disabled={uploadingPhoto}
                activeOpacity={0.7}
              >
                {uploadingPhoto ? (
                  <ActivityIndicator color={COLORS.textSecondary} />
                ) : (
                  <Text style={styles.photoAddText}>＋</Text>
                )}
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* 하단 여백 */}
        <View style={styles.bottomSpacing} />
        </ScrollView>

        {/* 저장 버튼 */}
        <View style={styles.bottomActions}>
          <Button
            title={
              !isCard
                ? selectedAsanas.length === 0
                  ? "아사나를 골라 주세요"
                  : "저장"
                : !cardAsana
                  ? "카드를 골라 주세요"
                  : memoLeft > 0
                    ? `${memoLeft}자 더 적어 주세요`
                    : isEdit
                      ? "저장"
                      : "카드 모으기"
            }
            size="large"
            loading={loading}
            // 카드는 고른 카드와 글 길이로, 기록은 고른 아사나로 켜진다
            disabled={isCard ? !cardAsana || memoLeft > 0 : selectedAsanas.length === 0}
            onPress={handleSave}
            style={{ flex: 1 }}
          />
        </View>
      </KeyboardAvoidingView>

      {/* 아사나 검색 모달 */}
      <AsanaSearchModal
        visible={searchModalVisible}
        onClose={() => setSearchModalVisible(false)}
        onSelect={handleAsanaSelect}
        selectedAsanas={selectedAsanas}
      />
      <AsanaSearchModal
        visible={cardPickerVisible}
        onClose={() => setCardPickerVisible(false)}
        onSelect={(picked) => {
          if (picked[0]) setCardAsana(picked[0]);
        }}
        selectedAsanas={[]}
        single
      />
      <CardCollectOverlay
        info={collected}
        onDone={() => {
          setCollected(null);
          handleClose();
        }}
      />
    </SafeAreaView>
  );
}

// 고른 아사나: 기록 상세와 같은 3열 작은 카드. 마지막 칸(또는 빈 상태의 넓은 칸)이 더 고르기.
const PICK_COLS = 3;
const PICK_GAP = 10;
const PICK_W = Math.floor(
  (Dimensions.get("window").width - 40 - PICK_GAP * (PICK_COLS - 1)) / PICK_COLS,
);

function PickedAsanaGrid({
  asanas,
  onRemove,
  onAdd,
  canAdd,
}: {
  asanas: Asana[];
  onRemove: (id: string) => void;
  onAdd: () => void;
  canAdd: boolean;
}) {
  if (asanas.length === 0) {
    return (
      <TouchableOpacity style={styles.pickEmpty} onPress={onAdd} activeOpacity={0.8}>
        <Ionicons name="add" size={20} color={COLORS.textSecondary} />
        <Text style={styles.pickEmptyText}>수련한 아사나 고르기</Text>
      </TouchableOpacity>
    );
  }
  return (
    <View style={styles.pickGrid}>
      {asanas.map((a) => {
        const thumb = getAsanaThumbnailSource(a.image_number);
        return (
          <View key={a.id} style={[styles.pickCard, { width: PICK_W, height: PICK_W + 22 }]}>
            <View style={styles.pickImgWrap}>
              {thumb ? <Image source={thumb} style={styles.pickImg} contentFit="contain" /> : null}
            </View>
            <Text style={styles.pickName} numberOfLines={1}>
              {a.sanskrit_name_kr}
            </Text>
            <TouchableOpacity
              style={styles.pickRemove}
              onPress={() => onRemove(a.id)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel={`${a.sanskrit_name_kr} 빼기`}
            >
              <Ionicons name="close" size={13} color={COLORS.white} />
            </TouchableOpacity>
          </View>
        );
      })}
      {canAdd ? (
        <TouchableOpacity
          style={[styles.pickAdd, { width: PICK_W, height: PICK_W + 22 }]}
          onPress={onAdd}
          activeOpacity={0.8}
          accessibilityLabel="아사나 더 고르기"
        >
          <Ionicons name="add" size={22} color={COLORS.textSecondary} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  asanaCount: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONT.sans },
  pickEmpty: {
    height: 88,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: COLORS.borderStrong,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  pickEmptyText: { color: COLORS.textSecondary, fontSize: 14, fontFamily: FONT.sansSemiBold },
  pickGrid: { flexDirection: "row", flexWrap: "wrap", gap: PICK_GAP },
  pickCard: { borderRadius: 12, backgroundColor: "#F5F0E8", padding: 6, overflow: "hidden" },
  pickImgWrap: { flex: 1, marginTop: 8, alignItems: "center", justifyContent: "center" },
  pickImg: { width: "100%", height: "100%" },
  pickName: {
    color: "#2D2421",
    fontSize: 11,
    fontFamily: FONT.sansBold,
    textAlign: "center",
    paddingTop: 2,
  },
  pickRemove: {
    position: "absolute",
    top: 5,
    right: 5,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  pickAdd: {
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: COLORS.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  dateChips: { flexDirection: "row", gap: 8, marginBottom: 12 },
  cardPick: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  cardThumb: {
    width: 64,
    height: 80,
    borderRadius: 10,
    backgroundColor: "#F5F0E8",
    padding: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  cardThumbImg: { width: "100%", height: "100%" },
  cardName: { color: COLORS.text, fontSize: 17, fontFamily: FONT.sansBold },
  cardSub: { color: COLORS.textSecondary, fontSize: 12, fontFamily: FONT.sansRegular, marginTop: 4 },
  cardChange: { color: COLORS.textSecondary, fontSize: 13, fontFamily: FONT.sans },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    paddingTop: 60,
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  title: {
    fontSize: 32,
    fontFamily: FONT.sansBold,
    color: COLORS.text,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    fontFamily: FONT.sansRegular,
    color: COLORS.textSecondary,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  // 구역은 바탕 상자 없이 여백으로 나눈다 (상세 화면과 같은 느낌)
  section: {
    marginBottom: 28,
  },
  sectionHeader: {
    alignItems: "center",
    marginBottom: 16,
  },
  sectionLabel: {
    fontSize: 16,
    fontFamily: FONT.sansSemiBold,
    color: COLORS.text,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontFamily: FONT.sansBold,
    color: COLORS.text,
    letterSpacing: -0.5,
  },
  sectionSubtitle: {
    fontSize: 14,
    fontFamily: FONT.sansRegular,
    color: COLORS.textSecondary,
    marginBottom: 16,
    lineHeight: 20,
  },
  // 오늘의 카드 칸의 안내 문구: 제목과 왼쪽을 맞추고, 아래 버튼과 간격을 둔다
  cardNotice: {
    fontFamily: FONT.sansRegular,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
    marginLeft: 4,
    marginBottom: 12,
  },
  asanaCountText: {
    fontSize: 12,
    fontFamily: FONT.sansRegular,
    color: COLORS.textSecondary,
    textAlign: "right",
    marginTop: 8,
  },
  selectedAsanas: {
    marginTop: 16,
  },
  selectedAsanasTitle: {
    fontSize: 16,
    fontFamily: FONT.sansSemiBold,
    color: COLORS.text,
    marginBottom: 12,
  },
  memoInput: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    lineHeight: 25,
    fontFamily: FONT.sansRegular,
    color: COLORS.text,
    minHeight: 220,
    textAlignVertical: "top",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  characterCount: {
    fontSize: 12,
    fontFamily: FONT.sansRegular,
    color: COLORS.textSecondary,
    textAlign: "right",
    marginTop: 8,
  },
  statesContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  stateChip: {
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 24,
    borderWidth: 2,
    minWidth: 80,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  stateLabel: {
    fontSize: 14,
    fontFamily: FONT.sansSemiBold,
  },
  stateSubtitleText: {
    fontSize: 12,
    fontFamily: FONT.sansRegular,
    color: COLORS.textSecondary,
    textAlign: "right",
    marginTop: 12,
  },
  bottomActions: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 20,
    backgroundColor: COLORS.background,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceDark,
  },
  saveButtonContainer: {
    marginTop: 24,
    marginBottom: 32,
  },
  bottomSpacing: {
    height: 100,
  },
  photoGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10,
  },
  photoItem: {
    width: 78,
    height: 78,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: "hidden",
    position: "relative",
  },
  photoImg: { width: "100%", height: "100%" },
  photoAdd: {
    alignItems: "center",
    justifyContent: "center",
    borderStyle: "dashed",
  },
  photoAddText: { color: COLORS.textSecondary, fontSize: 28, fontFamily: FONT.sansRegular },
  photoRemoveBtn: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.error,
    alignItems: "center",
    justifyContent: "center",
  },
  photoRemoveText: { color: COLORS.white, fontSize: 11, fontFamily: FONT.sansBold },
});
