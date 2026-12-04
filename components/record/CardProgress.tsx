import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { COLORS } from "../../constants/Colors";
import { SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { CARD_GOAL, CARD_MILESTONES } from "../../lib/cards";

interface Props {
  count: number;
}

// 모은 카드 진행 막대: 서로 다른 카드 100장이 목표. 7, 30, 50, 100 에 눈금을 둔다.
export function CardProgress({ count }: Props) {
  const ratio = Math.min(count / CARD_GOAL, 1);
  const next = CARD_MILESTONES.find((m) => m > count);
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={styles.count}>
          <Text style={styles.goal}>아사나 카드  </Text>
          {count}
          <Text style={styles.goal}> / {CARD_GOAL}장</Text>
        </Text>
        <Text style={styles.hint}>
          {count >= CARD_GOAL
            ? "100장을 모두 모았어요"
            : next
              ? `${next}장까지 ${next - count}장 남았어요`
              : ""}
        </Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${ratio * 100}%` }]} />
        {CARD_MILESTONES.slice(0, -1).map((m) => (
          <View
            key={m}
            style={[
              styles.tick,
              { left: `${(m / CARD_GOAL) * 100}%` },
              count >= m && styles.tickDone,
            ]}
          />
        ))}
      </View>
      <View style={styles.labels}>
        {CARD_MILESTONES.map((m) => (
          <Text
            key={m}
            style={[
              styles.label,
              m === CARD_GOAL ? { right: 0 } : { left: `${(m / CARD_GOAL) * 100}%`, marginLeft: -8 },
              count >= m && styles.labelDone,
            ]}
          >
            {m}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: SPACING.lg },
  head: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginBottom: 8 },
  count: { color: COLORS.text, fontSize: 18, fontFamily: FONT.sansBold },
  goal: { color: COLORS.textSecondary, fontSize: 13, fontFamily: FONT.sans },
  hint: { color: COLORS.textSecondary, fontSize: 12, fontFamily: FONT.sans },
  track: { height: 6, borderRadius: 3, backgroundColor: COLORS.surface, overflow: "visible" },
  fill: { height: 6, borderRadius: 3, backgroundColor: COLORS.primary },
  tick: {
    position: "absolute",
    top: -2,
    width: 2,
    height: 10,
    marginLeft: -1,
    borderRadius: 1,
    backgroundColor: COLORS.borderStrong,
  },
  tickDone: { backgroundColor: COLORS.text },
  labels: { height: 14, marginTop: 5 },
  label: { position: "absolute", color: COLORS.textMuted, fontSize: 11, fontFamily: FONT.sans },
  labelDone: { color: COLORS.textSecondary },
});
