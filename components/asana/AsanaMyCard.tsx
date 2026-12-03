import React, { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { useAuth } from "../../hooks/useAuth";
import { useAllRecords } from "../../hooks/useDashboard";
import type { Asana } from "../../lib/api/asanas";
import { shortDate } from "../../lib/utils/date";
import type { Record as PracticeRecord } from "../../types/record";

interface Props {
  asana: Asana;
  /** 밝은 화면 위에 놓일 때 */
  light?: boolean;
}

// 아사나 상세의 "내가 쓴 글" 구역: 이 아사나를 그날의 카드로 삼아 쓴 글들.
// 쓴 글이 없으면 아무것도 그리지 않는다. (글은 수련 탭의 "오늘의 카드"에서 쓴다)
export function AsanaMyCard({ asana, light = false }: Props) {
  const { user } = useAuth();
  const { data: records } = useAllRecords(user?.id);

  const notes = useMemo(
    () =>
      ((records ?? []) as PracticeRecord[])
        .filter((r) => r.card_asana_id === asana.id)
        .sort((a, b) => String(b.practice_date || b.date).localeCompare(String(a.practice_date || a.date))),
    [records, asana.id],
  );

  if (!user?.id || notes.length === 0) return null;

  return (
    <View style={styles.wrap}>
      <Text style={[styles.title, light && { color: "#6B6B6B" }]}>내가 쓴 글 {notes.length}편</Text>
      {notes.map((r) => (
        <View key={r.id} style={[styles.note, light && styles.noteLight]}>
          <Text style={[styles.date, light && { color: "#9A9A9A" }]}>
            {shortDate(String(r.practice_date || r.date))}
          </Text>
          <Text style={[styles.memo, light && { color: "#111111" }]}>{r.memo || "글 없음"}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: SPACING.xxl },
  title: { color: COLORS.textSecondary, fontSize: 14, fontFamily: FONT.sans },
  note: {
    marginTop: SPACING.sm,
    padding: SPACING.lg,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  noteLight: { backgroundColor: "#F5F5F5", borderColor: "#E8E8E8" },
  date: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONT.sans, marginBottom: 6 },
  memo: { color: COLORS.text, fontSize: 14, fontFamily: FONT.sansRegular, lineHeight: 21 },
});
