import React from "react";
import {
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  ViewStyle,
} from "react-native";
import { COLORS } from "../../constants/Colors";
import { SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";

interface ChipProps {
  label: string;
  active?: boolean;
  color?: string;
  onPress?: () => void;
  size?: "sm" | "md";
  style?: StyleProp<ViewStyle>;
}

export function Chip({
  label,
  active = false,
  color,
  onPress,
  size = "md",
  style,
}: ChipProps) {
  // 선택 표시는 밝게 채운다. color 를 주면 그 색으로 (예: 통증 표시)
  const activeColor = color ?? COLORS.text;
  return (
    <TouchableOpacity
      style={[
        styles.base,
        size === "sm" ? styles.sm : styles.md,
        active && { backgroundColor: activeColor, borderColor: activeColor },
        style,
      ]}
      onPress={onPress}
      activeOpacity={0.7}
      disabled={!onPress}
    >
      <Text
        style={[
          size === "sm" ? styles.textSm : styles.textMd,
          active
            ? { color: color ? COLORS.white : COLORS.background, fontFamily: FONT.sansBold }
            : { color: COLORS.text },
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  md: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    minHeight: 36,
  },
  sm: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    minHeight: 28,
    minWidth: 36,
  },
  textSm: { fontSize: 12, fontFamily: FONT.sans },
  textMd: { fontSize: 14, fontFamily: FONT.sans },
});
