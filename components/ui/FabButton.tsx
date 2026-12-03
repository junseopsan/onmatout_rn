import React from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  ViewStyle,
} from "react-native";
import { COLORS } from "../../constants/Colors";
import { FONT } from "../../constants/Typography";

interface FabButtonProps {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}

// 오른쪽 아래에 떠 있는 버튼: 가운데 + 와 그 아래 글자. 글자 길이에 맞춰 너비가 늘어난다.
export function FabButton({
  label,
  onPress,
  loading,
  disabled,
  style,
}: FabButtonProps) {
  return (
    <TouchableOpacity
      style={[styles.btn, disabled && styles.btnDisabled, style]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.85}
    >
      {loading ? (
        <ActivityIndicator color={COLORS.white} size="small" />
      ) : (
        <>
          <Text style={styles.plus}>+</Text>
          <Text style={styles.label} numberOfLines={1}>
            {label}
          </Text>
        </>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    // 글자가 길면 옆으로 늘어난다 (양옆 여백 12)
    minWidth: 56,
    height: 56,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: "rgba(230, 50, 50, 0.78)", // primary + 살짝 투명
    alignItems: "center",
    justifyContent: "center",
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 5,
  },
  btnDisabled: {
    backgroundColor: COLORS.border,
    shadowOpacity: 0,
  },
  plus: {
    color: COLORS.white,
    fontSize: 18,
    fontFamily: FONT.sansBold,
    lineHeight: 20,
  },
  label: {
    color: COLORS.white,
    fontSize: 11,
    fontFamily: FONT.sansBold,
    marginTop: 1,
    letterSpacing: 0.3,
  },
});
