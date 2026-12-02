/**
 * CollapsingTop — useCollapsingTop 과 짝 (hilly_rn 과 같음). 위 영역(헤더, 필터)을 목록 위에 겹쳐 두고
 * 스크롤로 밀어 올린다. 상태바 여백(insets.top)도 이 안에 있어서, 접히면 목록이 상태바 밑까지 올라온다.
 *
 * enabled 가 아니면 그냥 흐름 안의 View 로 그린다.
 * safeTop: 안의 헤더가 상태바 여백을 스스로 갖고 있으면 false.
 */
import type { ReactNode } from "react";
import { View } from "react-native";
import Reanimated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS } from "../../constants/Colors";
import type { CollapsingTopState } from "../../hooks/useCollapsingTop";

export function CollapsingTop({
  collapsing,
  safeTop = true,
  children,
}: {
  collapsing: CollapsingTopState;
  safeTop?: boolean;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  if (!collapsing.enabled) return <View style={safeTop ? { paddingTop: insets.top } : undefined}>{children}</View>;
  return (
    <Reanimated.View
      style={[
        { position: "absolute", top: 0, left: 0, right: 0, zIndex: 10, backgroundColor: COLORS.background },
        collapsing.topStyle,
      ]}
    >
      <View style={safeTop ? { paddingTop: insets.top } : undefined} onLayout={collapsing.onTopLayout}>
        {children}
      </View>
    </Reanimated.View>
  );
}
