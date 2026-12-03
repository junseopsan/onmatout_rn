import { Ionicons } from "@expo/vector-icons";
import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Image } from "expo-image";
import React, { useState } from "react";
import {
  ActionSheetIOS,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Button as TButton, Card, YStack } from "tamagui";
import StoryShareModal from "../../components/StoryShareModal";
import { CATEGORIES } from "../../constants/categories";
import { COLORS } from "../../constants/Colors";
import { useNotification } from "../../contexts/NotificationContext";
import { useDeleteRecord } from "../../hooks/useRecords";
import { formatDate } from "../../lib/utils/dateFormatter";
import { getAsanaThumbnailSource } from "../../lib/asanaImages";
import { RootStackParamList } from "../../navigation/types";
import { useAuthStore } from "../../stores/authStore";
import { AsanaCategory } from "../../types/asana";
import { FONT } from "../../constants/Typography";
import { bodyCheckLines, parseBodyCheck } from "../../constants/bodyCheck";
import { Button } from "../../components/ui/Button";
import { yogaAIApi } from "../../lib/api/yogaAI";
import { useQueryClient } from "@tanstack/react-query";
import { Chip } from "../../components/ui/Chip";
import { recordsAPI } from "../../lib/api/records";

type RecordDetailRouteProp = RouteProp<RootStackParamList, "RecordDetail">;

export default function RecordDetailScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RecordDetailRouteProp>();
  const { record } = route.params;

  const deleteRecordMutation = useDeleteRecord();
  // 이 기록의 카드. 없으면(예전 기록) 담긴 아사나 중에서 고를 수 있다.
  const [cardId, setCardId] = useState<string | null>(record.card_asana_id ?? null);
  const [pickingCard, setPickingCard] = useState(false);
  const pickable: { id: string; name: string }[] = (Array.isArray(record.asanas) ? record.asanas : [])
    .map((a: any) => (a && typeof a === "object" ? { id: a.id as string, name: (a.sanskrit_name_kr as string) ?? "" } : null))
    .filter((a: { id: string; name: string } | null): a is { id: string; name: string } => !!a && !!a.id && !!a.name);
  const pickCard = (asanaId: string, name: string) => {
    Alert.alert("카드 고르기", `${name}를 이 날의 카드로 모을까요?`, [
      { text: "취소", style: "cancel" },
      {
        text: "모으기",
        onPress: async () => {
          setPickingCard(true);
          const res = await recordsAPI.setRecordCard(record.id, asanaId);
          setPickingCard(false);
          if (res.success) {
            setCardId(asanaId);
            cardQueryClient.invalidateQueries({ queryKey: ["allRecords"] });
            showSnackbar(`${name} 카드를 모았어요.`, "success");
          } else {
            Alert.alert("알림", res.message ?? "카드를 붙이지 못했어요.");
          }
        },
      },
    ]);
  };
  const bodyLines = bodyCheckLines(parseBodyCheck(record.body_check));
  const queryClient = useQueryClient();
  const cardQueryClient = queryClient;
  const [coachComment, setCoachComment] = useState<string | null>(record.ai_comment ?? null);
  const [coachLoading, setCoachLoading] = useState(false);
  const [coachFailed, setCoachFailed] = useState(false);
  const requestCoachComment = async () => {
    if (coachLoading) return;
    setCoachLoading(true);
    setCoachFailed(false);
    try {
      const c = await yogaAIApi.recordComment(record.id);
      if (c) {
        setCoachComment(c);
        queryClient.invalidateQueries({ queryKey: ["allRecords"] });
      } else {
        setCoachFailed(true);
      }
    } catch {
      setCoachFailed(true);
    } finally {
      setCoachLoading(false);
    }
  };
  const { showSnackbar } = useNotification();
  const [showStoryShareModal, setShowStoryShareModal] = useState(false);
  const user = useAuthStore((st) => st.user);

  // 메뉴 표시
  const showMenu = () => {
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ["취소", "공유", "수정", "삭제"],
          destructiveButtonIndex: 3,
          cancelButtonIndex: 0,
          title: "수련 기록",
        },
        (buttonIndex) => {
          if (buttonIndex === 1) {
            setShowStoryShareModal(true);
          } else if (buttonIndex === 2) {
            handleEdit();
          } else if (buttonIndex === 3) {
            handleDeleteRecord();
          }
        },
      );
    } else {
      Alert.alert("수련 기록", "작업을 선택하세요", [
        { text: "취소", style: "cancel" },
        { text: "공유", onPress: () => setShowStoryShareModal(true) },
        { text: "수정", onPress: handleEdit },
        { text: "삭제", style: "destructive", onPress: handleDeleteRecord },
      ]);
    }
  };

  // 수정 처리
  const handleEdit = () => {
    navigation.navigate("EditRecord", { record });
  };

  // 아사나 이미지: 로컬 썸네일
  const getAsanaImageSource = (imageNumber: string) =>
    getAsanaThumbnailSource(imageNumber);

  // 카테고리 정보 가져오기
  const getCategoryInfo = (categoryName: string) => {
    const category = CATEGORIES[categoryName as AsanaCategory];
    if (category) {
      return {
        label: category.label,
        color: category.color,
      };
    }
    return {
      label: "기타",
      color: COLORS.textSecondary,
    };
  };

  // 기록 삭제
  const handleDeleteRecord = () => {
    Alert.alert("기록 삭제", "이 수련 기록을 삭제하시겠습니까?", [
      {
        text: "취소",
        style: "cancel",
      },
      {
        text: "삭제",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteRecordMutation.mutateAsync(record.id);
            showSnackbar("수련 기록이 삭제되었습니다.", "success");
            navigation.goBack();
          } catch (error) {
            console.error("기록 삭제 실패:", error);
            showSnackbar("기록 삭제에 실패했습니다.", "error");
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      {/* 헤더 */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>수련 기록</Text>
        <TouchableOpacity onPress={showMenu} style={styles.menuButton}>
          <Ionicons name="ellipsis-horizontal" size={24} color={COLORS.text} />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* 메인 카드 */}
        <View style={styles.mainCard}>
          {/* 제목과 날짜 */}
          <View style={styles.headerCard}>
            <View style={styles.dateContainer}>
              <Ionicons
                name="calendar-outline"
                size={16}
                color={COLORS.accent}
              />
              <Text style={styles.dateText}>
                {formatDate(
                  record.practice_date || record.date || record.created_at,
                )}
              </Text>
            </View>
          </View>

          {/* 아사나 그리드 */}
          {record.asanas && record.asanas.length > 0 && (
            <View style={styles.asanasSection}>
              <View style={styles.asanasHeader}>
                <Text style={styles.asanasTitle}>수련한 아사나</Text>
              </View>
              <View style={styles.asanasGrid}>
                {record.asanas.map((asana: any, index: number) => {
                  const imageSource = getAsanaImageSource(asana.image_number);
                  const categoryInfo = getCategoryInfo(
                    asana.category_name_en || "",
                  );
                  return (
                    <Card
                      key={index}
                      backgroundColor="#4A4A4A"
                      borderRadius="$4"
                      overflow="hidden"
                      shadowColor="$shadow"
                      shadowOffset={{ width: 0, height: 2 }}
                      shadowOpacity={0.1}
                      shadowRadius={4}
                      elevation={3}
                      width="48%"
                      pressStyle={{ opacity: 0.8 }}
                    >
                      {/* 이미지 영역 */}
                      <YStack
                        height={160}
                        backgroundColor="#9A9A9A"
                        position="relative"
                      >
                        {imageSource ? (
                          <YStack
                            flex={1}
                            justifyContent="center"
                            alignItems="center"
                            backgroundColor="#FFFFFF"
                          >
                            <Image
                              source={imageSource}
                              style={{
                                width: "80%",
                                height: "80%",
                                maxWidth: 120,
                                maxHeight: 100,
                              }}
                              contentFit="contain"
                              placeholder="이미지 로딩 중..."
                              placeholderContentFit="contain"
                              onError={() => {
                                console.log(
                                  "아사나 이미지 로딩 실패:",
                                  asana.image_number,
                                );
                              }}
                            />
                          </YStack>
                        ) : (
                          <YStack
                            flex={1}
                            justifyContent="center"
                            alignItems="center"
                            backgroundColor="#9A9A9A"
                          >
                            <Text
                              style={{
                                fontSize: 28,
                                fontFamily: FONT.sansBold,
                                color: COLORS.textSecondary,
                              }}
                            >
                              이미지 없음
                            </Text>
                          </YStack>
                        )}

                        {/* 카테고리 배지를 이미지 영역 좌측 상단에 배치 */}
                        <View
                          style={{
                            position: "absolute",
                            top: 0,
                            left: 0,
                            shadowColor: "#000",
                            shadowOffset: { width: 0, height: 2 },
                            shadowOpacity: 0.3,
                            shadowRadius: 4,
                            elevation: 5,
                          }}
                        >
                          <TButton
                            backgroundColor={categoryInfo.color}
                            paddingHorizontal="$2"
                            paddingVertical="$1"
                            borderRadius={0}
                            borderTopLeftRadius={0}
                            borderTopRightRadius={0}
                            borderBottomLeftRadius={0}
                            borderBottomRightRadius={8}
                            disabled
                            height="auto"
                            minHeight={24}
                          >
                            <Text
                              style={{
                                fontSize: 11,
                                fontFamily: FONT.sansBold,
                                color: "white",
                              }}
                            >
                              {categoryInfo.label}
                            </Text>
                          </TButton>
                        </View>
                      </YStack>

                      {/* 내용 영역 */}
                      <YStack padding="$3" paddingTop="$1">
                        {/* 한국어 이름 */}
                        <Text
                          style={{
                            fontSize: 14,
                            fontFamily: FONT.sansBold,
                            color: "#FFFFFF",
                            marginBottom: 4,
                          }}
                          numberOfLines={1}
                        >
                          {asana.sanskrit_name_kr}
                        </Text>

                        {/* 영어 이름 */}
                        <Text
                          style={{
                            fontSize: 12,
                            fontFamily: FONT.sansRegular,
                            color: "#E0E0E0",
                            fontStyle: "italic",
                          }}
                          numberOfLines={1}
                        >
                          {asana.sanskrit_name_en}
                        </Text>
                      </YStack>
                    </Card>
                  );
                })}
              </View>
            </View>
          )}

          {/* 카드가 없는 예전 기록: 담긴 아사나 중 하나를 이 날의 카드로 고른다 */}
          {!cardId && pickable.length > 0 ? (
            <View style={styles.memoCard}>
              <View style={styles.memoHeader}>
                <Text style={styles.memoTitle}>이 기록의 카드 고르기</Text>
              </View>
              <Text style={[styles.memoContent, { color: COLORS.textSecondary, fontSize: 13, marginBottom: 10 }]}>
                이 글이 어떤 아사나에 대한 것인지 골라 주세요. 고른 아사나가 카드로 모여요.
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {pickable.map((a) => (
                  <Chip
                    key={a.id}
                    label={a.name}
                    size="sm"
                    onPress={pickingCard ? undefined : () => pickCard(a.id, a.name)}
                  />
                ))}
              </View>
            </View>
          ) : null}

          {/* AI 한마디 */}
          <View style={styles.memoCard}>
            <View style={styles.memoHeader}>
              <Text style={styles.memoTitle}>AI 한마디</Text>
            </View>
            {coachComment ? (
              <Text style={styles.memoContent}>{coachComment}</Text>
            ) : (
              <Button
                title={coachFailed ? "다시 받아 보기" : "이 기록에 대한 한마디 받기"}
                variant="secondary"
                size="small"
                loading={coachLoading}
                onPress={requestCoachComment}
                style={{ alignSelf: "flex-start" }}
              />
            )}
            {coachFailed && !coachComment ? (
              <Text style={[styles.memoContent, { color: COLORS.textMuted, fontSize: 12, marginTop: 8 }]}>
                지금은 한마디를 받지 못했어요. 잠시 후 다시 시도해 주세요.
              </Text>
            ) : null}
          </View>

          {/* 몸 상태 */}
          {bodyLines.length > 0 ? (
            <View style={styles.memoCard}>
              <View style={styles.memoHeader}>
                <Text style={styles.memoTitle}>몸 상태</Text>
              </View>
              {bodyLines.map((line) => (
                <Text key={line} style={styles.memoContent}>
                  {line}
                </Text>
              ))}
            </View>
          ) : null}

          {/* 메모 섹션 */}
          {record.memo && (
            <View style={styles.memoCard}>
              <View style={styles.memoHeader}>
                <Text style={styles.memoTitle}>메모</Text>
              </View>
              <Text style={styles.memoContent}>{record.memo}</Text>
            </View>
          )}

          {/* 사진 섹션 */}
          {Array.isArray(record.photos) && record.photos.length > 0 ? (
            <View style={styles.photoGrid}>
              {(record.photos as string[]).map((url, idx) => (
                <Image
                  key={`${url}-${idx}`}
                  source={{ uri: url }}
                  style={styles.photoTile}
                  contentFit="cover"
                />
              ))}
            </View>
          ) : null}

          {/* 공유 */}
          <View style={styles.actionsContainer}>
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => setShowStoryShareModal(true)}
              activeOpacity={0.7}
            >
              <Ionicons
                name="share-outline"
                size={16}
                color={COLORS.textSecondary}
              />
            </TouchableOpacity>
          </View>
        </View>

        {/* 하단 여백 */}
        <View style={styles.bottomSpacer} />
      </ScrollView>

      {/* 스토리 공유: 이미지 작게, 글 다 보이게 재배치된 카드 */}
      <StoryShareModal
        visible={showStoryShareModal}
        onClose={() => setShowStoryShareModal(false)}
        mode="record"
        record={record}
        userName={user?.profile?.name}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 60,
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surface,
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: FONT.sansSemiBold,
    color: COLORS.text,
  },
  menuButton: {
    padding: 8,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  mainCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  headerCard: {
    marginBottom: 24,
  },
  recordTitle: {
    fontSize: 24,
    fontFamily: FONT.sansBold,
    color: COLORS.text,
    marginBottom: 12,
    lineHeight: 32,
  },
  dateContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  dateText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    fontFamily: FONT.sans,
  },
  timeText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    fontFamily: FONT.sans,
  },
  asanasSection: {
    marginBottom: 24,
  },
  asanasHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
    gap: 8,
  },
  asanasTitle: {
    fontSize: 18,
    fontFamily: FONT.sansSemiBold,
    color: COLORS.text,
    flex: 1,
  },
  asanaCount: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  asanaCountText: {
    fontSize: 12,
    fontFamily: FONT.sansBold,
    color: "white",
  },
  asanasGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 12,
  },
  statesSection: {
    marginBottom: 12,
  },
  statesHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
    gap: 8,
  },
  statesTitle: {
    fontSize: 18,
    fontFamily: FONT.sansSemiBold,
    color: COLORS.text,
  },
  statesContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  stateChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  stateText: {
    fontSize: 14,
    fontFamily: FONT.sans,
  },
  memoCard: {
    marginTop: 12,
  },
  memoHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    gap: 8,
  },
  memoTitle: {
    // 수련한 아사나 / 수련 상태 섹션 타이틀과 동일한 스타일
    fontSize: 18,
    fontFamily: FONT.sansSemiBold,
    color: COLORS.text,
  },
  memoContent: {
    fontSize: 15,
    fontFamily: FONT.sansRegular,
    color: COLORS.text,
    lineHeight: 22,
  },
  photoGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 12,
    marginBottom: 12,
  },
  photoTile: {
    width: "32%",
    aspectRatio: 1,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
  },
  bottomSpacer: {
    height: 40,
  },
  actionsContainer: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 4,
    paddingHorizontal: 6,
    backgroundColor: "rgba(0, 0, 0, 0.1)",
    borderRadius: 12,
  },
});
