import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { useAuth } from "../../hooks/useAuth";
import { useAllRecords } from "../../hooks/useDashboard";
import type { Asana } from "../../lib/api/asanas";
import { openCardDates } from "../../lib/cards";
import { shortDate } from "../../lib/utils/date";
import { RootStackParamList } from "../../navigation/types";
import type { Record as PracticeRecord } from "../../types/record";
import { Button } from "../ui/Button";

type Nav = NativeStackNavigationProp<RootStackParamList>;

interface Props {
  asana: Asana;
}

// 아사나 상세의 "내 카드" 구역: 이 아사나로 쓴 글과, 오늘의 카드로 쓰기 버튼.
// 로그인하지 않았으면 아무것도 그리지 않는다.
export function AsanaMyCard({ asana }: Props) {
  const navigation = useNavigation<Nav>();
  const { user } = useAuth();
  const { data: records } = useAllRecords(user?.id);

  const notes = useMemo(
    () =>
      ((records ?? []) as PracticeRecord[])
        .filter((r) => r.card_asana_id === asana.id)
        .sort((a, b) => String(b.practice_date || b.date).localeCompare(String(a.practice_date || a.date))),
    [records, asana.id],
  );
  const canWrite = useMemo(() => openCardDates((records ?? []) as PracticeRecord[]).length > 0, [records]);

  if (!user?.id) return null;

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={styles.title}>
          {notes.length > 0 ? `내가 쓴 글 ${notes.length}편` : "아직 모으지 않은 카드예요"}
        </Text>
        {canWrite ? (
          <Button
            title="오늘의 카드로 쓰기"
            size="small"
            variant="outline"
            onPress={() => navigation.navigate("NewRecord", { cardAsana: asana })}
          />
        ) : null}
      </View>
      {notes.map((r) => (
        <View key={r.id} style={styles.note}>
          <Text style={styles.date}>{shortDate(String(r.practice_date || r.date))}</Text>
          <Text style={styles.memo}>{r.memo || "글 없음"}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: SPACING.xxl },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm },
  title: { flex: 1, color: COLORS.textSecondary, fontSize: 14, fontFamily: FONT.sans },
  note: {
    marginTop: SPACING.sm,
    padding: SPACING.lg,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  date: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONT.sans, marginBottom: 6 },
  memo: { color: COLORS.text, fontSize: 14, fontFamily: FONT.sansRegular, lineHeight: 21 },
});
