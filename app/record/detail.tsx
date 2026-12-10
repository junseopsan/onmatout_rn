import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import React, { useMemo, useState } from "react";
import { Alert, Dimensions, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SequenceGrid, type SequenceGridItem } from "../../components/routine/SequenceGrid";
import StoryShareModal from "../../components/StoryShareModal";
import { Button } from "../../components/ui/Button";
import { DetailHeader } from "../../components/ui/DetailHeader";
import { Sheet } from "../../components/ui/Sheet";
import { COLORS } from "../../constants/Colors";
import { SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { useNotification } from "../../contexts/NotificationContext";
import { useDeleteRecord } from "../../hooks/useRecords";
import { yogaAIApi } from "../../lib/api/yogaAI";
import { formatDate } from "../../lib/utils/dateFormatter";
import { RootStackParamList } from "../../navigation/types";
import { useAuthStore } from "../../stores/authStore";

type RecordDetailRouteProp = RouteProp<RootStackParamList, "RecordDetail">;

const GUTTER = 20;
const PHOTO_GAP = 6;
// 사진은 한 줄에 세 장. 너비를 %로 주면 그려지지 않는 경우가 있어 px로 잡는다
const PHOTO_SIZE = Math.floor((Dimensions.get("window").width - GUTTER * 2 - PHOTO_GAP * 2) / 3);

// 수련 기록 상세: 그날 남긴 글이 먼저, 그다음 사진, 수련한 아사나, AI 한마디.
// 바탕 상자 없이 구역 사이를 여백과 가는 선으로 나눈다.
export default function RecordDetailScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RecordDetailRouteProp>();
  const { record } = route.params;

  const deleteRecordMutation = useDeleteRecord();
  const queryClient = useQueryClient();
  const { showSnackbar } = useNotification();
  const user = useAuthStore((st) => st.user);

  const [menuOpen, setMenuOpen] = useState(false);
  const [showStoryShareModal, setShowStoryShareModal] = useState(false);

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

  // 머리줄 제목은 수련한 날. 올해 기록이면 연도는 뺀다.
  const title = useMemo(() => {
    const full = formatDate(record.practice_date || record.date || record.created_at);
    const thisYear = `${new Date().getFullYear()}년 `;
    return full.startsWith(thisYear) ? full.slice(thisYear.length) : full;
  }, [record.practice_date, record.date, record.created_at]);

  // 수련한 아사나: 시퀀스 상세와 같은 3열 카드로 보인다
  const asanaItems: SequenceGridItem[] = useMemo(
    () =>
      (Array.isArray(record.asanas) ? record.asanas : [])
        .filter((a: any) => a && typeof a === "object" && a.id)
        .map((a: any, i: number) => ({
          id: `${a.id}-${i}`,
          asanas: {
            id: a.id as string,
            sanskrit_name_kr: (a.sanskrit_name_kr as string) ?? "",
            image_number: (a.image_number as string | null) ?? null,
            category_key: (a.category_key as string | null) ?? null,
          },
        })),
    [record.asanas],
  );

  const photos: string[] = Array.isArray(record.photos) ? record.photos : [];

  const handleEdit = () => {
    navigation.navigate("NewRecord", { mode: "record", editRecord: record });
  };

  const handleDeleteRecord = () => {
    Alert.alert("기록 삭제", "이 수련 기록을 삭제하시겠습니까?", [
      { text: "취소", style: "cancel" },
      {
        text: "삭제",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteRecordMutation.mutateAsync(record.id);
            queryClient.invalidateQueries({ queryKey: ["allRecords"] });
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

  // 메뉴를 닫은 뒤에 다음 동작을 한다 (시트가 닫히는 중에 다른 창을 띄우면 겹친다)
  const afterMenu = (fn: () => void) => {
    setMenuOpen(false);
    setTimeout(fn, 250);
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <DetailHeader
        onBack={() => navigation.goBack()}
        title={title}
        serif={false}
        trailing={{ kind: "icon", icon: "ellipsis-horizontal", onPress: () => setMenuOpen(true) }}
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* 그날 남긴 글 */}
        {record.memo ? <Text style={styles.memo}>{record.memo}</Text> : null}

        {/* 사진 */}
        {photos.length > 0 ? (
          <View style={styles.photoGrid}>
            {photos.map((url, idx) => (
              <Image
                key={`${url}-${idx}`}
                source={{ uri: url }}
                style={styles.photoTile}
                contentFit="cover"
              />
            ))}
          </View>
        ) : null}

        {/* 수련한 아사나 */}
        {asanaItems.length > 0 ? (
          <View style={[styles.section, (record.memo || photos.length > 0) && styles.sectionLine]}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>수련한 아사나</Text>
              <Text style={styles.sectionCount}>{asanaItems.length}개</Text>
            </View>
            <SequenceGrid
              items={asanaItems}
              horizontalInset={GUTTER * 2}
              onPressAsana={(asanaId) => navigation.navigate("AsanaDetail", { id: asanaId })}
            />
          </View>
        ) : null}

        {/* AI 한마디: 오늘의 기록에만. 카드로 쓴 글에는 받지 않는다 */}
        {record.card_asana_id ? null : (
          <View style={[styles.section, styles.sectionLine]}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>AI 한마디</Text>
            </View>
            {coachComment ? (
              <Text style={styles.coach}>{coachComment}</Text>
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
              <Text style={styles.coachFail}>
                지금은 한마디를 받지 못했어요. 잠시 후 다시 시도해 주세요.
              </Text>
            ) : null}
          </View>
        )}
      </ScrollView>

      {/* 메뉴: 공유, 수정, 삭제 */}
      <Sheet visible={menuOpen} onClose={() => setMenuOpen(false)}>
        <View style={{ gap: SPACING.sm }}>
          <Button
            title="공유"
            variant="secondary"
            onPress={() => afterMenu(() => setShowStoryShareModal(true))}
          />
          <Button title="수정" variant="secondary" onPress={() => afterMenu(handleEdit)} />
          <Button title="삭제" variant="destructive" onPress={() => afterMenu(handleDeleteRecord)} />
        </View>
      </Sheet>

      {/* 스토리 공유: 이미지 작게, 글 다 보이게 재배치된 카드 */}
      <StoryShareModal
        visible={showStoryShareModal}
        onClose={() => setShowStoryShareModal(false)}
        mode="record"
        record={record}
        userName={user?.profile?.name}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { paddingHorizontal: GUTTER, paddingTop: SPACING.md, paddingBottom: 48 },
  memo: {
    color: COLORS.text,
    fontSize: 16,
    lineHeight: 26,
    fontFamily: FONT.sansRegular,
  },
  photoGrid: { flexDirection: "row", flexWrap: "wrap", gap: PHOTO_GAP, marginTop: SPACING.lg },
  photoTile: {
    width: PHOTO_SIZE,
    height: PHOTO_SIZE,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
  },
  section: { paddingTop: SPACING.xl, marginTop: SPACING.xl },
  sectionLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.border },
  sectionHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginBottom: SPACING.md,
  },
  sectionTitle: { color: COLORS.textSecondary, fontSize: 14, fontFamily: FONT.sansSemiBold },
  sectionCount: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONT.sans },
  coach: { color: COLORS.text, fontSize: 15, lineHeight: 24, fontFamily: FONT.sansRegular },
  coachFail: {
    color: COLORS.textMuted,
    fontSize: 12,
    lineHeight: 18,
    fontFamily: FONT.sansRegular,
    marginTop: 8,
  },
});
