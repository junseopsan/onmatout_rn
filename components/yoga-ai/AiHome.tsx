import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useState } from "react";
import {
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import Reanimated from "react-native-reanimated";
import { COLORS } from "../../constants/Colors";
import { SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { useAuth } from "../../hooks/useAuth";
import { yogaAIApi } from "../../lib/api/yogaAI";
import { timeAgo } from "../../lib/utils/date";
import { RootStackParamList } from "../../navigation/types";
import { SideSheet } from "../ui/SideSheet";

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Session = {
  threadId: string;
  title: string;
  lastAt: string;
  count: number;
};

// 요가톡 탭의 AI 상담 칸: 고민을 바로 적어 새 상담을 시작한다. 지난 상담은 오른쪽 패널에서 골라 이어 간다. 예시 고민은 상담 화면 안에서 보인다.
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
  const [sessions, setSessions] = useState<Session[]>([]);
  const [question, setQuestion] = useState("");
  const [pastOpen, setPastOpen] = useState(false);

  const send = () => {
    const q = question.trim();
    if (!q) return;
    Keyboard.dismiss();
    setQuestion("");
    navigation.navigate("YogaAiAssistant", { initialQuestion: q });
  };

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
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: SPACING.md + topInset,
          paddingBottom: SPACING.xl + bottomInset,
        },
      ]}
    >
      <View style={styles.intro}>
        <Text style={styles.introText}>
          요가하면서 생긴 고민을 편하게 털어놓으세요.{"\n"}내 수련 기록도 함께
          보고 이야기해 드려요.
        </Text>
      </View>

      {/* 여기서 바로 적는다. 보내면 그 고민으로 상담 화면이 열려 답을 받는다 */}
      <View style={styles.ask}>
        <TextInput
          style={styles.askInput}
          value={question}
          onChangeText={setQuestion}
          placeholder="요즘 요가 고민을 적어 보세요"
          placeholderTextColor={COLORS.textSecondary}
          maxLength={1000}
          multiline
        />
        <TouchableOpacity
          style={[styles.askSend, !question.trim() && { opacity: 0.4 }]}
          onPress={send}
          disabled={!question.trim()}
          accessibilityLabel="보내기"
        >
          <Ionicons name="arrow-up" size={18} color={COLORS.white} />
        </TouchableOpacity>
      </View>

      {/* 지난 상담은 오른쪽 패널에서 */}
      {sessions.length > 0 ? (
        <TouchableOpacity
          style={styles.pastBtn}
          activeOpacity={0.7}
          onPress={() => setPastOpen(true)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Text style={styles.pastText}>지난 상담 {sessions.length}</Text>
          <Ionicons
            name="chevron-forward"
            size={14}
            color={COLORS.textSecondary}
          />
        </TouchableOpacity>
      ) : null}

      <Text style={styles.disclaimer}>
        AI 답변은 의료 상담이 아니에요.{"\n"}통증이나 부상은 선생님, 의료진과
        상의해 주세요.
      </Text>
      <SideSheet
        visible={pastOpen}
        onClose={() => setPastOpen(false)}
        title="지난 상담"
        side="right"
      >
        <ScrollView showsVerticalScrollIndicator={false}>
          {sessions.map((s) => (
            <TouchableOpacity
              key={s.threadId || "legacy"}
              style={styles.session}
              activeOpacity={0.8}
              onPress={() => {
                setPastOpen(false);
                navigation.navigate("YogaAiAssistant", {
                  threadId: s.threadId,
                });
              }}
            >
              <Text style={styles.sessionTitle} numberOfLines={2}>
                {s.title}
              </Text>
              <Text style={styles.sessionTime}>{timeAgo(s.lastAt)}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </SideSheet>
    </Reanimated.ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: SPACING.lg, flexGrow: 1 },
  intro: { alignItems: "center", gap: SPACING.md, paddingVertical: SPACING.lg },
  introText: {
    color: COLORS.text,
    fontSize: 14,
    lineHeight: 22,
    fontFamily: FONT.sansRegular,
    textAlign: "center",
  },
  ask: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingLeft: SPACING.lg,
    paddingRight: 6,
    paddingVertical: 6,
    minHeight: 48,
    borderRadius: 24,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  askInput: {
    flex: 1,
    maxHeight: 120,
    paddingTop: 8,
    paddingBottom: 8,
    color: COLORS.text,
    fontSize: 14,
    fontFamily: FONT.sansRegular,
  },
  askSend: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  pastBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-end",
    gap: 2,
    marginTop: SPACING.md,
  },
  pastText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontFamily: FONT.sansRegular,
  },
  session: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  sessionTitle: {
    flex: 1,
    color: COLORS.text,
    fontSize: 14,
    fontFamily: FONT.sansRegular,
  },
  sessionTime: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontFamily: FONT.sansRegular,
  },
  disclaimer: {
    color: COLORS.textMuted,
    fontSize: 11,
    lineHeight: 17,
    fontFamily: FONT.sansRegular,
    textAlign: "center",
    marginTop: SPACING.xl,
  },
});
