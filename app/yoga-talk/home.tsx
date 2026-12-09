import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TAB_BAR_HEIGHT } from "../../components/navigation/OnmatoutTabBar";
import { CollapsingTop } from "../../components/ui/CollapsingTop";
import { OmIcon } from "../../components/ui/OmIcon";
import { PageHeader } from "../../components/ui/PageHeader";
import { WorryBoard } from "../../components/worry/WorryBoard";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { FONT, TEXT } from "../../constants/Typography";
import { useAuth } from "../../hooks/useAuth";
import { useCollapsingTop } from "../../hooks/useCollapsingTop";
import { yogaAIApi } from "../../lib/api/yogaAI";
import { timeAgo } from "../../lib/utils/date";
import { RootStackParamList } from "../../navigation/types";

type Nav = NativeStackNavigationProp<RootStackParamList>;

// 요가톡 탭: 맨 위에 AI 상담으로 가는 줄, 그 아래 익명 고민 게시판(함께 나누기).
// 선생님과 수련생의 1:1 대화, 그룹 채팅 목록(thread-list.tsx)은 탭에서 내렸다.
export default function YogaTalkHomeScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const collapsing = useCollapsingTop(true);
  const [entryH, setEntryH] = useState(140);
  const [aiLast, setAiLast] = useState<{
    question: string;
    created_at: string;
  } | null>(null);

  // AI 상담에서 돌아오면 마지막 질문을 새로 읽는다
  useFocusEffect(
    useCallback(() => {
      if (!user?.id) return;
      yogaAIApi
        .lastQuestion(user.id)
        .then(setAiLast)
        .catch(() => {});
    }, [user?.id]),
  );

  return (
    <View style={styles.safe}>
      <CollapsingTop collapsing={collapsing}>
        <View
          onLayout={(e) => {
            const h = Math.round(e.nativeEvent.layout.height);
            if (h > 0) setEntryH((p) => (p === h ? p : h));
          }}
        >
          <PageHeader title="요가톡" style={styles.header} />
          <View style={styles.entryWrap}>
            <TouchableOpacity
              style={styles.entry}
              activeOpacity={0.8}
              onPress={() => navigation.navigate("YogaAiAssistant")}
            >
              <View style={styles.aiAvatar}>
                <OmIcon size={24} color={COLORS.white} />
              </View>
              <View style={styles.entryMain}>
                <Text style={styles.entryName} numberOfLines={1}>
                  AI 상담
                </Text>
                <Text style={styles.entrySub} numberOfLines={1}>
                  {aiLast
                    ? `나: ${aiLast.question}`
                    : "요가 고민을 편하게 털어놓으세요"}
                </Text>
              </View>
              {aiLast ? (
                <Text style={styles.entryTime}>
                  {timeAgo(aiLast.created_at)}
                </Text>
              ) : null}
              <Ionicons
                name="chevron-forward"
                size={16}
                color={COLORS.textMuted}
              />
            </TouchableOpacity>
          </View>
        </View>
      </CollapsingTop>
      <WorryBoard
        topInset={insets.top + entryH}
        bottomInset={TAB_BAR_HEIGHT}
        onScroll={collapsing.onScroll}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  header: { paddingHorizontal: SPACING.lg, paddingBottom: SPACING.sm },
  entryWrap: { paddingHorizontal: SPACING.lg, paddingBottom: SPACING.sm },
  entry: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 10,
    paddingHorizontal: SPACING.md,
  },
  aiAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  entryMain: { flex: 1, gap: 2 },
  entryName: {
    ...TEXT.bodyMed,
    color: COLORS.text,
    fontSize: 15,
    fontFamily: FONT.sansSemiBold,
  },
  entrySub: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontFamily: FONT.sansRegular,
  },
  entryTime: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontFamily: FONT.sansRegular,
  },
});
