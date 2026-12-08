import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { COLORS } from "../../constants/Colors";
import { FONT } from "../../constants/Typography";

// 목록 위에서 보기 조건을 고르는 작은 칩. 요가톡의 대화 칸(전체, 안읽음, 폴더)과 함께 나누기 칸(모두의 고민, 내 고민)이 같이 쓴다.
export function FilterChip({
  label,
  active,
  badge,
  onPress,
  onLongPress,
}: {
  label: string;
  active: boolean;
  badge?: number;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.chip, active && styles.chipActive]}
      onPress={onPress}
      onLongPress={onLongPress}
      activeOpacity={0.8}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
      {badge ? (
        <View style={styles.chipBadge}>
          <Text style={styles.chipBadgeText}>{badge > 99 ? "99+" : badge}</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: { backgroundColor: COLORS.text, borderColor: COLORS.text },
  chipText: { color: COLORS.textSecondary, fontSize: 13, fontFamily: FONT.sansBold },
  chipTextActive: { color: COLORS.background },
  chipBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    backgroundColor: COLORS.error,
    alignItems: "center",
    justifyContent: "center",
  },
  chipBadgeText: { color: COLORS.white, fontSize: 10, fontFamily: FONT.sansBold },
});
