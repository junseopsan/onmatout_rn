import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TAB_BAR_HEIGHT } from "../../components/navigation/OnmatoutTabBar";
import { CollapsingTop } from "../../components/ui/CollapsingTop";
import { OmIcon } from "../../components/ui/OmIcon";
import { WorryBoard } from "../../components/worry/WorryBoard";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { useAuth } from "../../hooks/useAuth";
import { useCollapsingTop } from "../../hooks/useCollapsingTop";
import { yogaAIApi } from "../../lib/api/yogaAI";
import { RootStackParamList } from "../../navigation/types";

type Nav = NativeStackNavigationProp<RootStackParamList>;

const HEADER_H = 36 + SPACING.sm;

// 요가톡 탭: 맨 위에 AI 상담 카드, 그 아래 익명 고민 게시판(함께 나누기). 머리줄 왼쪽 + 는 고민 나누기.
// 선생님과 수련생의 1:1 대화, 그룹 채팅 목록(thread-list.tsx)은 탭에서 내렸다.
export default function YogaTalkHomeScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const collapsing = useCollapsingTop(true, insets.top + HEADER_H);
  const { user } = useAuth();
  // AI 상담 카드에 마지막으로 물어본 것을 보여 준다
  const [aiLast, setAiLast] = useState<{ question: string; created_at: string } | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!user?.id) return;
      yogaAIApi.lastQuestion(user.id).then(setAiLast).catch(() => {});
    }, [user?.id]),
  );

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
        </View>
      </CollapsingTop>
      <WorryBoard
        topInset={insets.top + HEADER_H}
        bottomInset={TAB_BAR_HEIGHT}
        onScroll={collapsing.onScroll}
        showFab={false}
        top={
          <TouchableOpacity
            style={styles.aiCard}
            onPress={() => navigation.navigate("YogaAiAssistant")}
            activeOpacity={0.85}
          >
            <View style={styles.aiAvatar}>
              <OmIcon size={24} color={COLORS.white} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.aiTitle}>AI 상담</Text>
              <Text style={styles.aiSub} numberOfLines={1}>
                {aiLast ? `나: ${aiLast.question}` : "요가 고민을 편하게 털어놓으세요"}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
          </TouchableOpacity>
        }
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
  aiCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  aiAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  aiTitle: { fontFamily: FONT.sansSemiBold, fontSize: 16, color: COLORS.text },
  aiSub: { fontFamily: FONT.sansRegular, fontSize: 13, color: COLORS.textSecondary, marginTop: 3 },
});
