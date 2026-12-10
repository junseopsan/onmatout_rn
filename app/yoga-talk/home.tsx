import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useState } from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DmList } from "../../components/dm/DmList";
import { TAB_BAR_HEIGHT } from "../../components/navigation/OnmatoutTabBar";
import { CollapsingTop } from "../../components/ui/CollapsingTop";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { WorryBoard } from "../../components/worry/WorryBoard";
import { COLORS } from "../../constants/Colors";
import { SPACING } from "../../constants/Design";
import { useCollapsingTop } from "../../hooks/useCollapsingTop";
import { RootStackParamList } from "../../navigation/types";

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Pane = "worry" | "talk";

const HEADER_H = 46 + SPACING.sm * 2;

// 요가톡 탭: 고민 상담소(익명 고민 게시판)와 대화(AI 상담, 수련자와의 1:1 대화) 두 칸.
// 머리줄 왼쪽 + 는 칸에 따라 고민 나누기 또는 수련자 둘러보기.
export default function YogaTalkHomeScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const collapsing = useCollapsingTop(true, insets.top + HEADER_H);
  const [pane, setPane] = useState<Pane>("worry");
  // 한 번 연 칸은 그대로 두고 가리기만 한다 (다시 열 때 깜빡이지 않게)
  const [talkOpened, setTalkOpened] = useState(false);
  const [unread, setUnread] = useState(0);
  const topInset = insets.top + HEADER_H;

  return (
    <View style={styles.safe}>
      <CollapsingTop collapsing={collapsing}>
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.addBtn}
            onPress={() => navigation.navigate(pane === "worry" ? "WorryWrite" : "PractitionerList")}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel={pane === "worry" ? "고민 나누기" : "수련자 둘러보기"}
          >
            <Ionicons name="add" size={28} color={COLORS.text} />
          </TouchableOpacity>
          <SegmentedControl<Pane>
            style={{ flex: 1 }}
            options={[
              { value: "worry", label: "고민 상담소" },
              { value: "talk", label: "대화", badge: unread },
            ]}
            value={pane}
            onChange={(v) => {
              if (v === "talk") setTalkOpened(true);
              setPane(v);
            }}
          />
          {/* 가운데 칸 고르기가 화면 한가운데 오도록 + 와 같은 너비를 비워 둔다 */}
          <View style={{ width: 28 }} />
        </View>
      </CollapsingTop>
      <View style={pane === "worry" ? styles.pane : styles.paneHidden}>
        <WorryBoard
          topInset={topInset}
          bottomInset={TAB_BAR_HEIGHT}
          onScroll={collapsing.onScroll}
          showFab={false}
        />
      </View>
      {talkOpened ? (
        <View style={pane === "talk" ? styles.pane : styles.paneHidden}>
          <DmList
            topInset={topInset}
            bottomInset={TAB_BAR_HEIGHT}
            onScroll={collapsing.onScroll}
            onUnread={setUnread}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    height: HEADER_H,
  },
  addBtn: {
    width: 28,
    height: 36,
    alignItems: "flex-start",
    justifyContent: "center",
    marginLeft: -4,
  },
  pane: { flex: 1 },
  paneHidden: { display: "none" },
});
