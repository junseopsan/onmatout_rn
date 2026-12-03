import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";

interface Props {
  /** true 면 밝은 배경(해), false 면 어두운 배경(달) */
  light: boolean;
  onToggle: () => void;
}

const W = 64;
const H = 32;
const PAD = 3;
const THUMB = H - PAD * 2;

// 아사나 그림의 배경을 고르는 스위치. 왼쪽이 달(어두운 배경), 오른쪽이 해(밝은 배경)이고
// 동그란 손잡이가 지금 고른 쪽에 놓인다.
export function FigureThemeSwitch({ light, onToggle }: Props) {
  const x = useRef(new Animated.Value(light ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(x, { toValue: light ? 1 : 0, duration: 180, useNativeDriver: true }).start();
  }, [light, x]);

  const track = light ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.12)";
  const thumb = light ? "#111111" : "#FAFAFA";
  const onIcon = light ? "#FFFFFF" : "#0A0A0A"; // 손잡이 위의 아이콘
  const offIcon = light ? "rgba(0,0,0,0.45)" : "rgba(255,255,255,0.55)";

  return (
    <Pressable
      onPress={onToggle}
      hitSlop={10}
      accessibilityRole="switch"
      accessibilityState={{ checked: light }}
      accessibilityLabel="그림 배경 밝게 보기"
      style={[styles.track, { backgroundColor: track }]}
    >
      <Animated.View
        style={[
          styles.thumb,
          { backgroundColor: thumb, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, W - PAD * 2 - THUMB] }) }] },
        ]}
      />
      <View style={styles.icons} pointerEvents="none">
        <View style={styles.cell}>
          <Ionicons name="moon" size={14} color={light ? offIcon : onIcon} />
        </View>
        <View style={styles.cell}>
          <Ionicons name="sunny" size={15} color={light ? onIcon : offIcon} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { width: W, height: H, borderRadius: H / 2, padding: PAD, justifyContent: "center" },
  thumb: { width: THUMB, height: THUMB, borderRadius: THUMB / 2 },
  icons: {
    position: "absolute",
    left: PAD,
    right: PAD,
    top: PAD,
    bottom: PAD,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  cell: { width: THUMB, height: THUMB, alignItems: "center", justifyContent: "center" },
});
