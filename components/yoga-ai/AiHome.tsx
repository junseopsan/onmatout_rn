import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useMemo, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Reanimated from "react-native-reanimated";
import { pickSuggestions } from "../../app/yoga-talk/ai-assistant";
import { COLORS } from "../../constants/Colors";
import { SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { useAuth } from "../../hooks/useAuth";
import { useRoles } from "../../hooks/useRoles";
import { yogaAIApi } from "../../lib/api/yogaAI";
import { timeAgo } from "../../lib/utils/date";
import { RootStackParamList } from "../../navigation/types";
import { OmIcon } from "../ui/OmIcon";

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Session = { threadId: string; title: string; lastAt: string; count: number };

// 요가톡 탭의 AI 상담 칸: 고민을 적어 새 상담을 시작하거나, 예시 고민을 누르거나, 지난 상담을 이어 간다.
// 상담 자체는 AI 상담 화면(YogaAiAssistant)에서 한다.
export function AiHome({
  topInset = 0,
  bottomInset = 0,
  onScroll,
}: {
  topInset?: number;
  bottomInset?: number;
  onScroll?: React.ComponentProps<typeof Reanimated.ScrollView>["onScroll"];
}) {
  const navigation = useNavigation<Nav>();
  const { user } = useAuth();
  const { isTeacher } = useRoles();
  const suggestions = useMemo(() => pickSuggestions(isTeacher), [isTeacher]);
  const [sessions, setSessions] = useState<Session[]>([]);

  useFocusEffect(
    useCallback(() => {
      if (!user?.id) return;
      yogaAIApi
        .listMySessions(user.id)
        .then((list) => setSessions(list as Session[]))
        .catch(() => {});
    }, [user?.id]),
  );

  return (
    <Reanimated.ScrollView
      onScroll={onScroll}
      scrollEventThrottle={16}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        styles.content,
        { paddingTop: SPACING.md + topInset, paddingBottom: SPACING.xl + bottomInset },
      ]}
    >
      <View style={styles.intro}>
        <View style={styles.avatar}>
          <OmIcon size={28} color={COLORS.white} />
        </View>
        <Text style={styles.introText}>
          요가하면서 생긴 고민을 편하게 털어놓으세요.{"\n"}내 수련 기록도 함께 보고 이야기해 드려요.
        </Text>
      </View>

      {/* 입력창처럼 보이는 버튼: 누르면 새 상담 화면이 열린다 */}
      <TouchableOpacity
        style={styles.ask}
        activeOpacity={0.8}
        onPress={() => navigation.navigate("YogaAiAssistant")}
      >
        <Text style={styles.askText}>요즘 요가 고민을 적어 보세요</Text>
        <View style={styles.askSend}>
          <Ionicons name="arrow-up" size={18} color={COLORS.white} />
        </View>
      </TouchableOpacity>

      <View style={styles.suggestions}>
        {suggestions.map((q) => (
          <TouchableOpacity
            key={q}
            style={styles.suggestion}
            activeOpacity={0.7}
            onPress={() => navigation.navigate("YogaAiAssistant", { initialQuestion: q })}
          >
            <Text style={styles.suggestionText}>{q}</Text>
            <Ionicons name="chevron-forward" size={14} color={COLORS.textMuted} />
          </TouchableOpacity>
        ))}
      </View>

      {sessions.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>지난 상담</Text>
          {sessions.map((s) => (
            <TouchableOpacity
              key={s.threadId || "legacy"}
              style={styles.session}
              activeOpacity={0.8}
              onPress={() => navigation.navigate("YogaAiAssistant", { threadId: s.threadId })}
            >
              <Text style={styles.sessionTitle} numberOfLines={1}>
                {s.title}
              </Text>
              <Text style={styles.sessionTime}>{timeAgo(s.lastAt)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      <Text style={styles.disclaimer}>
        AI 답변은 의료 상담이 아니에요. 통증이나 부상은 선생님, 의료진과 상의해 주세요.
      </Text>
    </Reanimated.ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: SPACING.lg, flexGrow: 1 },
  intro: { alignItems: "center", gap: SPACING.md, paddingVertical: SPACING.lg },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  introText: {
    color: COLORS.text,
    fontSize: 14,
    lineHeight: 22,
    fontFamily: FONT.sansRegular,
    textAlign: "center",
  },
  ask: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: SPACING.lg,
    paddingRight: 6,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  askText: { flex: 1, color: COLORS.textSecondary, fontSize: 14, fontFamily: FONT.sansRegular },
  askSend: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  suggestions: { gap: 8, marginTop: SPACING.md },
  suggestion: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  suggestionText: { flex: 1, color: COLORS.text, fontSize: 13, fontFamily: FONT.sansSemiBold },
  section: {
    marginTop: SPACING.xl,
    paddingTop: SPACING.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  sectionTitle: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontFamily: FONT.sansSemiBold,
    marginBottom: SPACING.sm,
  },
  session: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  sessionTitle: { flex: 1, color: COLORS.text, fontSize: 14, fontFamily: FONT.sansRegular },
  sessionTime: { color: COLORS.textMuted, fontSize: 11, fontFamily: FONT.sansRegular },
  disclaimer: {
    color: COLORS.textMuted,
    fontSize: 11,
    lineHeight: 17,
    fontFamily: FONT.sansRegular,
    textAlign: "center",
    marginTop: SPACING.xl,
  },
});
