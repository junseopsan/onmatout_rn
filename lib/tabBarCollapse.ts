import { makeMutable, runOnJS, withTiming } from "react-native-reanimated";

/**
 * 탭바 접힘 (hilly_rn 과 같은 동작). 탭 루트 목록을 아래로 내리면 위 영역(상태바 영역 포함)이 사라지고
 * 탭바가 통째로 작아진다. 0 = 펼침, 1 = 접힘.
 * reanimated 공유값을 모듈 하나로 두어 스크롤 핸들러(UI 스레드)가 바로 바꾸고,
 * 탭바와 화면 위 영역이 useAnimatedStyle 로 읽는다. 탭을 바꾸거나 화면을 떠나면 0 으로.
 */
export const tabBarCollapse = makeMutable(0);
/** 접혔을 때 탭바 축소 비율 (1 - 이 값), 아래 가운데를 축으로 */
export const TAB_BAR_COLLAPSE_SCALE = 0.15;

export function setTabBarCollapsed(collapsed: boolean, duration = 220): void {
  tabBarCollapse.value = withTiming(collapsed ? 1 : 0, { duration });
}

/**
 * 마지막으로 목록이 움직인 시각. 관성으로 흐르는 목록을 멈추려고 댄 손가락이
 * 카드 누름으로 처리되지 않게 카드 onPress 맨 앞에서 `if (wasJustScrolling()) return`.
 */
export const lastListScrollAt = makeMutable(0);
let jsLastScrollAt = 0;
function markScrollJS(t: number) {
  jsLastScrollAt = t;
}
/** 스크롤 핸들러(worklet) 안에서 부른다 */
export function markListScroll() {
  "worklet";
  const now = Date.now();
  if (now - lastListScrollAt.value < 80) return;
  lastListScrollAt.value = now;
  runOnJS(markScrollJS)(now);
}
export function wasJustScrolling(withinMs = 300): boolean {
  return Date.now() - jsLastScrollAt < withinMs;
}
