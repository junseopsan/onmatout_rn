import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TAB_BAR_HEIGHT } from "../../components/navigation/OnmatoutTabBar";
import { CollapsingTop } from "../../components/ui/CollapsingTop";
import { OmIcon } from "../../components/ui/OmIcon";
import { WorryBoard } from "../../components/worry/WorryBoard";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { useCollapsingTop } from "../../hooks/useCollapsingTop";
import { RootStackParamList } from "../../navigation/types";

type Nav = NativeStackNavigationProp<RootStackParamList>;

const HEADER_H = 36 + SPACING.sm;

// 요가톡 탭: 익명 고민 게시판(함께 나누기). 머리줄 왼쪽 + 는 고민 나누기, 오른쪽은 AI 상담.
// 선생님과 수련생의 1:1 대화, 그룹 채팅 목록(thread-list.tsx)은 탭에서 내렸다.
export default function YogaTalkHomeScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const collapsing = useCollapsingTop(true, insets.top + HEADER_H);

  return (
    <View style={styles.safe}>
      <CollapsingTop collapsing={collapsing}>
        {/* 머리줄: 왼쪽 + 는 다른 탭의 + 와 같은 자리 */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.addBtn}
            onPress={() => navigation.navigate("WorryWrite")}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel="고민 나누기"
          >
            <Ionicons name="add" size={28} color={COLORS.text} />
          </TouchableOpacity>
          <View style={{ flex: 1 }} />
          <TouchableOpacity
            style={styles.aiBtn}
            onPress={() => navigation.navigate("YogaAiAssistant")}
            activeOpacity={0.8}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <View style={styles.aiAvatar}>
              <OmIcon size={13} color={COLORS.white} />
            </View>
            <Text style={styles.aiText}>AI 상담</Text>
          </TouchableOpacity>
        </View>
      </CollapsingTop>
      <WorryBoard
        topInset={insets.top + HEADER_H}
        bottomInset={TAB_BAR_HEIGHT}
        onScroll={collapsing.onScroll}
        showFab={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    height: HEADER_H,
  },
  addBtn: {
    width: 32,
    height: 36,
    alignItems: "flex-start",
    justifyContent: "center",
    marginLeft: -4,
  },
  aiBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 32,
    paddingLeft: 5,
    paddingRight: 12,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  aiAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  aiText: { fontFamily: FONT.sansSemiBold, fontSize: 13, color: COLORS.text },
});
