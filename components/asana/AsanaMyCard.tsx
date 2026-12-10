import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import React, { useMemo } from "react";
import { Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { useNotification } from "../../contexts/NotificationContext";
import { useAuth } from "../../hooks/useAuth";
import { useAllRecords } from "../../hooks/useDashboard";
import { useDeleteRecord } from "../../hooks/useRecords";
import type { Asana } from "../../lib/api/asanas";
import { shortDate } from "../../lib/utils/date";
import { RootStackParamList } from "../../navigation/types";
import type { Record as PracticeRecord } from "../../types/record";

interface Props {
  asana: Asana;
  /** 밝은 화면 위에 놓일 때 */
  light?: boolean;
  /** "내가 쓴 글 N편" 제목을 보일지. 모은 카드에서 연 화면에서는 뺀다 */
  showTitle?: boolean;
}

// 아사나 상세의 "내가 쓴 글" 구역: 이 아사나를 그날의 카드로 삼아 쓴 글들.
// 쓴 글이 없으면 아무것도 그리지 않는다. (글은 수련 탭의 "오늘의 카드"에서 쓴다)
// 바탕 없이 날짜와 글만 보이고, 글 사이는 가는 선으로 나눈다. 오른쪽 ... 에서 고치거나 지운다.
export function AsanaMyCard({ asana, light = false, showTitle = true }: Props) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const queryClient = useQueryClient();
  const { showSnackbar } = useNotification();
  const { user } = useAuth();
  const { data: records } = useAllRecords(user?.id);
  const deleteRecord = useDeleteRecord();

  const notes = useMemo(
    () =>
      ((records ?? []) as PracticeRecord[])
        .filter((r) => r.card_asana_id === asana.id)
        .sort((a, b) => String(b.practice_date || b.date).localeCompare(String(a.practice_date || a.date))),
    [records, asana.id],
  );

  if (!user?.id || notes.length === 0) return null;

  const openMenu = (r: PracticeRecord) => {
    Alert.alert("내가 쓴 글", undefined, [
      { text: "고치기", onPress: () => navigation.navigate("NewRecord", { mode: "card", editRecord: r }) },
      {
        text: "지우기",
        style: "destructive",
        onPress: () =>
          Alert.alert("글 지우기", "이 글을 지울까요? 이 글로 모은 카드도 함께 사라질 수 있어요.", [
            { text: "취소", style: "cancel" },
            {
              text: "지우기",
              style: "destructive",
              onPress: async () => {
                try {
                  await deleteRecord.mutateAsync(r.id);
                  queryClient.invalidateQueries({ queryKey: ["allRecords"] });
                  showSnackbar("글을 지웠어요.", "success");
                } catch {
                  showSnackbar("지우지 못했어요. 잠시 뒤 다시 해 주세요.", "error");
                }
              },
            },
          ]),
      },
      { text: "취소", style: "cancel" },
    ]);
  };

  const line = light ? "#E8E8E8" : COLORS.border;

  return (
    <View style={styles.wrap}>
      {showTitle ? (
        <Text style={[styles.title, light && { color: "#6B6B6B" }]}>내가 쓴 글 {notes.length}편</Text>
      ) : null}
      {notes.map((r, i) => {
        const photos = Array.isArray(r.photos) ? (r.photos as string[]) : [];
        return (
          <View
            key={r.id}
            style={[styles.note, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: line }]}
          >
            <View style={styles.noteHead}>
              <Text style={[styles.date, light && { color: "#9A9A9A" }]}>
                {shortDate(String(r.practice_date || r.date))}
              </Text>
              <TouchableOpacity
                onPress={() => openMenu(r)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityLabel="글 고치기, 지우기"
              >
                <Ionicons
                  name="ellipsis-horizontal"
                  size={18}
                  color={light ? "#9A9A9A" : COLORS.textMuted}
                />
              </TouchableOpacity>
            </View>
            <Text style={[styles.memo, light && { color: "#111111" }]}>{r.memo || "글 없음"}</Text>
            {photos.length > 0 ? (
              <View style={styles.photos}>
                {photos.map((u) => (
                  <Image key={u} source={{ uri: u }} style={styles.photo} contentFit="cover" />
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: SPACING.xxl },
  title: { color: COLORS.textSecondary, fontSize: 14, fontFamily: FONT.sans, marginBottom: SPACING.xs },
  note: { paddingVertical: SPACING.md },
  noteHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  date: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONT.sans },
  memo: { color: COLORS.text, fontSize: 15, fontFamily: FONT.sansRegular, lineHeight: 23 },
  photos: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm, marginTop: SPACING.sm },
  photo: { width: 84, height: 84, borderRadius: RADIUS.md, backgroundColor: COLORS.surface },
});
