/**
 * useCollapsingTop — 탭 루트 목록 화면의 "스크롤하면 위 영역이 사라지고 탭바가 작아지는" 동작 (hilly_rn 과 같음)
 *
 * 쓰는 법: 위 영역(헤더, 필터)을 `CollapsingTop` 으로 감싸고, 목록은 `Reanimated.FlatList`(또는 ScrollView)에
 * `onScroll={c.onScroll} scrollEventThrottle={16}`, contentContainerStyle 의 paddingTop 에 `c.topH` 를 더한다.
 *
 * - 아래로 24px 넘게 끌면 접히고(맨 위 48px 안에선 안 접힘), 위로 56px 넘게 끌면 펼쳐진다. 맨 위 8px 안이면 항상 펼침.
 * - 위 영역은 목록 위에 겹쳐 두고 translateY 로 밀어 올린다. 높이를 줄이면 목록 뷰포트가 바뀌어
 *   접힘과 펼침이 반복된다.
 * - 탭바 축소는 같은 공유값(lib/tabBarCollapse)을 OnmatoutTabBar 가 읽는다. 화면을 떠나면 펼쳐 둔다.
 */
import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useState } from "react";
import type { LayoutChangeEvent } from "react-native";
import {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { markListScroll, setTabBarCollapsed, tabBarCollapse } from "../lib/tabBarCollapse";

const COLLAPSE_AFTER = 24;
const EXPAND_AFTER = 56;
const TOP_ZONE = 48;
const AT_TOP = 8;

export function useCollapsingTop(enabled = true, initialTopH = 110) {
  const [topH, setTopH] = useState(initialTopH);
  const onTopLayout = useCallback((e: LayoutChangeEvent) => {
    const h = Math.round(e.nativeEvent.layout.height);
    if (h > 0) setTopH((p) => (p === h ? p : h));
  }, []);

  const lastY = useSharedValue(0);
  const target = useSharedValue(0);
  // 한 방향으로 쌓인 이동량 — 손가락이 살짝 흔들려도 바뀌지 않게
  const accum = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      const y = e.contentOffset.y;
      markListScroll();
      const dy = y - lastY.value;
      lastY.value = y;
      accum.value = accum.value > 0 === dy > 0 ? accum.value + dy : dy;
      let next = target.value;
      if (y <= AT_TOP) next = 0;
      else if (accum.value > COLLAPSE_AFTER && y > TOP_ZONE) next = 1;
      else if (accum.value < -EXPAND_AFTER) next = 0;
      if (next !== target.value) {
        target.value = next;
        tabBarCollapse.value = withTiming(next, { duration: next ? 240 : 320 });
      }
    },
  });

  const topStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -topH * tabBarCollapse.value }],
    opacity: 1 - tabBarCollapse.value,
  }));

  useFocusEffect(
    useCallback(() => {
      return () => {
        target.value = 0;
        setTabBarCollapsed(false);
      };
    }, [target]),
  );

  return {
    enabled,
    /** 위 영역 높이 — 목록 contentContainerStyle.paddingTop 에 더할 것 (enabled 아니면 0) */
    topH: enabled ? topH : 0,
    onTopLayout,
    onScroll: enabled ? onScroll : undefined,
    topStyle,
  };
}

export type CollapsingTopState = ReturnType<typeof useCollapsingTop>;
