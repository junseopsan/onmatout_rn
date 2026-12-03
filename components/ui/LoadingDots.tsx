import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { COLORS } from "../../constants/Colors";

interface Props {
  /** 점 하나의 지름 */
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
  /** true 면 남은 공간 한가운데에 놓는다 (화면 전체를 기다릴 때) */
  fill?: boolean;
}

// 앱 공통 로딩 표시: 점 세 개가 차례로 숨 쉬듯 밝아졌다 흐려진다.
// "불러오는 중" 같은 글 없이 이것만 쓴다.
export function LoadingDots({ size = 7, color = COLORS.accent, style, fill = false }: Props) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(t, { toValue: 1, duration: 1200, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [t]);

  // 점마다 같은 움직임을 1/5 박자씩 늦게 시작한다
  const dot = (i: number) => {
    const s = i * 0.18;
    const opacity = t.interpolate({
      inputRange: [0, s, s + 0.2, s + 0.45, 1],
      outputRange: [0.25, 0.25, 1, 0.25, 0.25],
      extrapolate: "clamp",
    });
    const scale = t.interpolate({
      inputRange: [0, s, s + 0.2, s + 0.45, 1],
      outputRange: [0.8, 0.8, 1.15, 0.8, 0.8],
      extrapolate: "clamp",
    });
    return (
      <Animated.View
        key={i}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          opacity,
          transform: [{ scale }],
        }}
      />
    );
  };

  return (
    <View
      style={[styles.row, { gap: size * 0.9 }, fill && styles.fill, style]}
      accessibilityRole="progressbar"
      accessibilityLabel="불러오는 중"
    >
      {[0, 1, 2].map(dot)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "center", alignSelf: "center" },
  fill: { flex: 1, alignSelf: "stretch" },
});
