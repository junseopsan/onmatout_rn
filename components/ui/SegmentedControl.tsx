import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  // 0보다 크면 글자 옆에 작은 빨간 점 (예: 안 읽은 대화가 있음)
  badge?: number;
}

// 두 개 이상의 옵션을 한 줄 토글로 전환하는 공용 세그먼트 컨트롤.
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  style?: object;
}) {
  return (
    <View style={[styles.wrap, style]}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <TouchableOpacity
            key={opt.value}
            style={[styles.segment, active && styles.segmentActive]}
            activeOpacity={0.8}
            onPress={() => onChange(opt.value)}
          >
            <Text style={[styles.label, active && styles.labelActive]}>
              {opt.label}
            </Text>
            {opt.badge && opt.badge > 0 ? <View style={styles.dot} /> : null}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    backgroundColor: COLORS.surfaceDark,
    borderRadius: RADIUS.pill,
    padding: 4,
    gap: 4,
  },
  segment: {
    flex: 1,
    flexDirection: "row",
    gap: 5,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
  },
  segmentActive: {
    backgroundColor: COLORS.text,
  },
  label: {
    fontSize: 14,
    fontFamily: FONT.sansBold,
    color: COLORS.textSecondary,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.error },
  labelActive: {
    color: COLORS.background,
  },
});
