import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useEffect, useState } from "react";
import { Alert, Dimensions, Keyboard, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import Reanimated from "react-native-reanimated";
import { COLORS } from "../../constants/Colors";
import { SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { useAuth } from "../../hooks/useAuth";
import { aiLimitMessage, yogaAIApi } from "../../lib/api/yogaAI";
import { useNotification } from "../../contexts/NotificationContext";
import { RootStackParamList } from "../../navigation/types";
import { Button } from "../ui/Button";
import { Sheet } from "../ui/Sheet";

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Session = { threadId: string; title: string; firstQuestion: string; lastAt: string; count: number };
// 방금 보낸 고민: 답이 다 만들어져야 지난 상담으로 기록되므로, 그 전까지는 이 쪽지로 보여 준다
type Pending = { question: string; at: number };
const PENDING_MAX_MS = 3 * 60 * 1000;

// 종이 색: 아사나 카드와 같은 계열. 지난 쪽지는 조금씩 다른 종이로 보이게 번갈아 쓴다.
const PAPER = "#F5F0E8";
const PAPERS = ["#EFE7D8", "#F2EBDD", "#E9E1D3"];
const INK = "#2D2421";
const INK_SOFT = "#8A7F74";
// 쪽지를 손으로 붙인 듯 조금씩 기울인다
const TILTS = ["-1.2deg", "0.9deg", "0.5deg", "-0.7deg"];

// 쪽지에 적는 날짜: 연도까지 ("2026년 12월 2일")
const noteDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
};

const GAP = 12;
const NOTE_W = Math.floor((Dimensions.get("window").width - SPACING.lg * 2 - GAP) / 2);

// 요가톡 탭의 AI 상담 칸: 큰 쪽지에 고민을 편하게 적어 보낸다. 지난 고민은 아래에 쪽지로 붙어 있다.
// 답을 주고받는 것은 AI 상담 화면(YogaAiAssistant)에서 한다.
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
  const { showSnackbar } = useNotification();
  // 길게 눌러 고른 쪽지 (메뉴: 삭제)
  const [menuFor, setMenuFor] = useState<Session | null>(null);

  const confirmDelete = (s: Session) =>
    Alert.alert("쪽지 삭제", "이 상담의 질문과 답이 모두 지워져요. 되돌릴 수 없어요.", [
      { text: "취소", style: "cancel" },
      {
        text: "삭제",
        style: "destructive",
        onPress: async () => {
          if (!user?.id) return;
          try {
            await yogaAIApi.deleteSession(user.id, s.threadId);
            setSessions((prev) => prev.filter((x) => x.threadId !== s.threadId));
            showSnackbar("쪽지를 지웠어요.", "success");
          } catch {
            showSnackbar("지우지 못했어요.", "error");
          }
        },
      },
    ]);

  const send = () => {
    const q = question.trim();
    if (!q || limited) return;
    Keyboard.dismiss();
    setQuestion("");
    setPending({ question: q, at: Date.now() });
    navigation.navigate("YogaAiAssistant", { initialQuestion: q });
  };

  const [pending, setPending] = useState<Pending | null>(null);
  // 오늘 쓴 횟수와 하루 한도
  const [usage, setUsage] = useState<{ used: number; limit: number } | null>(null);
  const left = usage ? Math.max(0, usage.limit - usage.used) : null;
  const limited = left === 0;

  const reload = useCallback(async () => {
    if (!user?.id) return;
    try {
      setSessions((await yogaAIApi.listMySessions(user.id)) as Session[]);
      setUsage(await yogaAIApi.dailyUsage().catch(() => null));
    } catch {
      // 못 읽으면 그대로 둔다
    }
  }, [user?.id]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  // 방금 보낸 고민이 기록으로 들어왔으면 임시 쪽지를 뗀다
  const arrived =
    !!pending &&
    sessions.some(
      (s) => s.firstQuestion === pending.question && new Date(s.lastAt).getTime() >= pending.at - 60000,
    );
  useEffect(() => {
    if (!pending) return;
    if (arrived) {
      setPending(null);
      return;
    }
    // 답이 만들어질 때까지 몇 초마다 다시 읽는다. 너무 오래 걸리면 그만둔다.
    const t = setInterval(() => {
      if (Date.now() - pending.at > PENDING_MAX_MS) setPending(null);
      else reload();
    }, 4000);
    return () => clearInterval(t);
  }, [pending, arrived, reload]);

  return (
    <Reanimated.ScrollView
      onScroll={onScroll}
      scrollEventThrottle={16}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={[
        styles.content,
        { paddingTop: SPACING.md + topInset, paddingBottom: SPACING.xl + bottomInset },
      ]}
    >
      {/* 큰 쪽지: 여기에 아무렇게나 적는다 */}
      <View style={styles.note}>
        <TextInput
          style={styles.noteInput}
          value={question}
          onChangeText={setQuestion}
          placeholder={"요즘 요가하면서 드는 고민을\n편하게 적어 보세요."}
          placeholderTextColor={INK_SOFT}
          maxLength={1000}
          multiline
          textAlignVertical="top"
        />
        <View style={styles.noteFoot}>
          <Text style={styles.noteHint}>
            {limited && usage
              ? aiLimitMessage(usage.limit)
              : left !== null && usage
                ? `오늘 ${left}번 더 이야기할 수 있어요 (하루 ${usage.limit}번)`
                : "내 수련 기록도 함께 보고 이야기해 드려요"}
          </Text>
          <TouchableOpacity
            style={[styles.send, (!question.trim() || limited) && { opacity: 0.35 }]}
            onPress={send}
            disabled={!question.trim() || limited}
            accessibilityLabel="AI에게 보내기"
          >
            <Ionicons name="arrow-up" size={18} color={COLORS.white} />
          </TouchableOpacity>
        </View>
      </View>

      {/* 지난 고민: 쪽지로 붙어 있다 */}
      {sessions.length > 0 || pending ? (
        <View style={styles.past}>
          {pending && !arrived ? (
            <View style={[styles.pastNote, { backgroundColor: PAPER, transform: [{ rotate: "0.8deg" }] }]}>
              <Text style={styles.pastText} numberOfLines={4}>
                {pending.question}
              </Text>
              <Text style={styles.pastTime}>답을 적는 중이에요</Text>
            </View>
          ) : null}
          {sessions.map((s, i) => (
            <TouchableOpacity
              key={s.threadId || "legacy"}
              style={[
                styles.pastNote,
                { backgroundColor: PAPERS[i % PAPERS.length], transform: [{ rotate: TILTS[i % TILTS.length] }] },
              ]}
              activeOpacity={0.85}
              onPress={() => navigation.navigate("YogaAiAssistant", { threadId: s.threadId })}
              onLongPress={() => setMenuFor(s)}
              delayLongPress={350}
            >
              <Text style={styles.pastText} numberOfLines={4}>
                {s.title}
              </Text>
              <Text style={styles.pastTime}>{noteDate(s.lastAt)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      <Text style={styles.disclaimer}>
        AI 답변은 의료 상담이 아니에요.{"\n"}통증이나 부상은 선생님, 의료진과 상의해 주세요.
      </Text>
      {/* 쪽지를 길게 누르면 나오는 메뉴 */}
      <Sheet visible={!!menuFor} onClose={() => setMenuFor(null)}>
        <Button
          title="삭제"
          variant="destructive"
          onPress={() => {
            const s = menuFor;
            setMenuFor(null);
            if (s) setTimeout(() => confirmDelete(s), 250);
          }}
        />
      </Sheet>
    </Reanimated.ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: SPACING.lg, flexGrow: 1 },
  note: {
    backgroundColor: PAPER,
    borderRadius: 6,
    padding: SPACING.lg,
    minHeight: 240,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
  },
  noteInput: {
    flex: 1,
    minHeight: 160,
    color: INK,
    fontSize: 17,
    lineHeight: 27,
    fontFamily: FONT.sansRegular,
    padding: 0,
  },
  noteFoot: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: SPACING.sm },
  noteHint: { flex: 1, color: INK_SOFT, fontSize: 12, fontFamily: FONT.sansRegular },
  send: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  past: { flexDirection: "row", flexWrap: "wrap", gap: GAP, marginTop: SPACING.xl },
  pastNote: {
    width: NOTE_W,
    height: NOTE_W * 0.86,
    borderRadius: 4,
    padding: 12,
    justifyContent: "space-between",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  pastText: { color: INK, fontSize: 14, lineHeight: 21, fontFamily: FONT.sansRegular },
  pastTime: { color: INK_SOFT, fontSize: 11, fontFamily: FONT.sansRegular },
  disclaimer: {
    color: COLORS.textMuted,
    fontSize: 11,
    lineHeight: 17,
    fontFamily: FONT.sansRegular,
    textAlign: "center",
    marginTop: SPACING.xl,
  },
});
