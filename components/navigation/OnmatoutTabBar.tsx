/**
 * OnmatoutTabBar — 하단 탭바 (hilly_rn HillyTabBar 와 같은 모양, 같은 동작).
 * 바닥에서 띄운 둥근 유리 상자. 활성 탭을 감싼 칩이 새 탭으로 미끄러져 이동한다.
 *
 * 칩 위치는 "창 너비 ÷ 탭 수" 추정 대신 아이콘+라벨 묶음의 실제 프레임을 onLayout 으로 재서 얹는다.
 * 그래서 기기나 글자 크기가 달라도 항상 정중앙에 온다.
 * 칩 폭은 모든 탭에서 같다(가장 넓은 라벨 기준). 폭 애니메이션 없이 translateX 만 움직인다.
 * 목록을 내리면(useCollapsingTop) 바 전체가 아래 가운데를 축으로 작아진다.
 */
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { BlurView } from "expo-blur";
import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Reanimated, { useAnimatedStyle, useDerivedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS } from "../../constants/Colors";
import { TAB_BAR_COLLAPSE_SCALE, tabBarCollapse } from "../../lib/tabBarCollapse";
import { FONT } from "../../constants/Typography";

/** 탭바가 차지하는 바닥 공간(바 높이 + 아래 여백). 탭 화면들이 목록 아래 여백으로 쓴다 */
export const TAB_BAR_HEIGHT = 90;
const BAR_HEIGHT = 60;
const BAR_SIDE = 16;
const PADDING_TOP = 6;
const PADDING_BOTTOM = 6;

/** 아이콘+라벨 묶음 바깥으로 칩이 번지는 여백 */
const CHIP_PAD_X = 16;
const CHIP_PAD_Y = 7;

type Frame = { x: number; y: number; width: number; height: number };
/** 아이템(탭바 기준) + 그 안의 아이콘/라벨 묶음(아이템 기준). 좌표계가 달라 따로 잰다 */
type TabFrame = { item: Frame; group: Frame };

const EMPTY: Frame = { x: 0, y: 0, width: 0, height: 0 };
const same = (a: Frame | undefined, b: Frame) =>
  !!a &&
  Math.abs(a.x - b.x) < 0.5 &&
  Math.abs(a.y - b.y) < 0.5 &&
  Math.abs(a.width - b.width) < 0.5 &&
  Math.abs(a.height - b.height) < 0.5;

export function OnmatoutTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const [frames, setFrames] = useState<Record<number, TabFrame>>({});
  const x = useRef(new Animated.Value(0)).current;
  const shown = useRef(false);

  // 접힘 — 위 영역보다 느긋하게(420ms). 같은 속도면 툭 줄어 보였다
  const slow = useDerivedValue(() => withTiming(tabBarCollapse.value > 0.5 ? 1 : 0, { duration: 420 }));
  const barAnim = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - slow.value * TAB_BAR_COLLAPSE_SCALE }],
  }));

  const active = frames[state.index];
  const list = Object.values(frames);
  const chipW = list.length > 0 ? Math.max(...list.map((f) => f.group.width)) + CHIP_PAD_X * 2 : 0;
  const chipH = list.length > 0 ? Math.max(...list.map((f) => f.group.height)) + CHIP_PAD_Y * 2 : 0;
  // 가로: 아이템 중심 / 세로: 아이템 안의 묶음 중심
  const chipLeft = active ? active.item.x + active.item.width / 2 - chipW / 2 : 0;
  const chipTop = active ? active.item.y + active.group.y + active.group.height / 2 - chipH / 2 : 0;

  useEffect(() => {
    if (!active || chipW === 0) return;
    // 첫 배치는 애니메이션 없이 — 앱 진입 때 칩이 왼쪽에서 날아오지 않게
    if (!shown.current) {
      shown.current = true;
      x.setValue(chipLeft);
      return;
    }
    Animated.spring(x, {
      toValue: chipLeft,
      useNativeDriver: true,
      damping: 20,
      stiffness: 220,
      mass: 0.9,
    }).start();
  }, [chipLeft, chipW, active, x]);

  const onFrame = (index: number, part: "item" | "group") => (e: LayoutChangeEvent) => {
    const next = e.nativeEvent.layout;
    setFrames((prev) => {
      const cur = prev[index];
      if (same(cur?.[part], next)) return prev;
      return {
        ...prev,
        [index]: {
          item: part === "item" ? next : cur?.item ?? EMPTY,
          group: part === "group" ? next : cur?.group ?? EMPTY,
        },
      };
    });
  };

  return (
    <Reanimated.View
      style={[styles.bar, { bottom: Math.max(insets.bottom - 4, 12), transformOrigin: "bottom center" }, barAnim]}
    >
      {/* 유리 배경 — 뒤 콘텐츠가 흐리게 비친다. 그 위 옅은 어둠으로 글자 대비 유지. 안드로이드는 반투명 색만 */}
      {Platform.OS === "ios" ? (
        <BlurView pointerEvents="none" intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
      ) : null}
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: Platform.OS === "ios" ? "rgba(10, 10, 10, 0.45)" : "rgba(23, 23, 23, 0.92)" },
        ]}
      />
      {/* 활성 칩 — 아이템보다 뒤에 그린다 */}
      {active && chipW > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: chipTop,
            left: 0,
            width: chipW,
            height: chipH,
            borderRadius: 20,
            backgroundColor: "rgba(255,255,255,0.10)",
            transform: [{ translateX: x }],
          }}
        />
      ) : null}

      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const focused = state.index === index;
        const color = focused
          ? options.tabBarActiveTintColor ?? COLORS.primary
          : options.tabBarInactiveTintColor ?? COLORS.textSecondary;
        const label =
          typeof options.tabBarLabel === "string" ? options.tabBarLabel : options.title ?? route.name;

        const onPress = () => {
          // Tab.Navigator 의 screenListeners.tabPress (로그인 확인)가 여기서 발화한다
          const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
        };

        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
            style={styles.item}
            onLayout={onFrame(index, "item")}
          >
            {/* 이 묶음의 프레임이 곧 칩의 기준 */}
            <View style={styles.group} onLayout={onFrame(index, "group")}>
              {options.tabBarIcon?.({ focused, color, size: 24 })}
              <Text style={[styles.label, { color }]} numberOfLines={1}>
                {label}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </Reanimated.View>
  );
}

const styles = StyleSheet.create({
  // 바닥에 붙은 띠가 아니라 양옆, 아래를 띄운 둥근 상자. bottom 은 인셋에 따라 렌더에서
  bar: {
    flexDirection: "row",
    alignItems: "center",
    height: BAR_HEIGHT,
    paddingTop: PADDING_TOP,
    paddingBottom: PADDING_BOTTOM,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    overflow: "hidden",
    position: "absolute",
    left: BAR_SIDE,
    right: BAR_SIDE,
    ...(Platform.OS === "ios"
      ? {
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.35,
          shadowRadius: 12,
        }
      : { elevation: 10 }),
  },
  item: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-end",
    alignSelf: "stretch",
    paddingBottom: 5,
  },
  group: {
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 2,
  },
  label: {
    fontSize: 11,
    fontFamily: FONT.sans,
  },
});
