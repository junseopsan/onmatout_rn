import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { yogaAIApi } from "../../lib/api/yogaAI";
import { haptics } from "../../lib/haptics";
import { PillInput } from "../ui/PillInput";
import { RevealText } from "../ui/RevealText";
import { Sheet } from "../ui/Sheet";

interface Props {
  visible: boolean;
  onClose: () => void;
  asanaName: string;
}

type Turn = { question: string; answer?: string; failed?: boolean };

// 화면에 보이는 글과, 코치에게 실제로 보내는 질문(아사나 이름 포함)
const PRESETS: { label: string; ask: (name: string) => string }[] = [
  { label: "정렬에서 가장 중요한 점", ask: (n) => `${n} 정렬에서 가장 중요한 점은 무엇인가요?` },
  { label: "자주 하는 실수와 고치는 법", ask: (n) => `${n} 할 때 자주 하는 실수와 고치는 방법을 알려 주세요` },
  { label: "어려울 때 쉬운 변형", ask: (n) => `${n} 동작이 어려울 때 할 수 있는 쉬운 변형이 있나요?` },
];

const newThreadId = () =>
  "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });

// 아사나 상세에서 여는 코치 대화 시트. 이 동작에 대해 묻고 바로 그 자리에서 답을 본다.
// 대화는 수련 코치의 대화함에도 남는다.
export function AsanaCoachSheet({ visible, onClose, asanaName }: Props) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const threadId = useRef(newThreadId());
  const scrollRef = useRef<ScrollView>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const toEnd = () => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);

  // shown: 말풍선에 보이는 글, sent: 코치에게 보내는 글 (첫 질문에는 아사나 이름을 붙인다)
  const ask = async (shown: string, sent: string) => {
    if (busy || !sent.trim()) return;
    haptics.select();
    setBusy(true);
    setText("");
    const index = turns.length;
    setTurns((prev) => [...prev, { question: shown }]);
    toEnd();
    try {
      const res = await yogaAIApi.ask({ question: sent, threadId: threadId.current });
      if (!alive.current) return;
      setTurns((prev) => prev.map((t, i) => (i === index ? { ...t, answer: res.answer } : t)));
    } catch {
      if (!alive.current) return;
      setTurns((prev) => prev.map((t, i) => (i === index ? { ...t, failed: true } : t)));
    } finally {
      if (alive.current) setBusy(false);
      toEnd();
    }
  };

  const askTyped = () => {
    const q = text.trim();
    if (!q) return;
    // 같은 대화 안에서는 코치가 앞 문답을 기억하므로, 첫 질문에만 아사나 이름을 붙인다
    ask(q, turns.length === 0 ? `${asanaName}에 대해 궁금해요. ${q}` : q);
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={asanaName}
      description="수련 코치에게 이 동작을 물어보세요"
      heightPct={0.78}
      scrollable={false}
      footer={
        <View style={styles.inputRow}>
          <View style={{ flex: 1 }}>
            <PillInput
              value={text}
              onChangeText={setText}
              placeholder="궁금한 점을 적어 주세요"
              maxLength={300}
              returnKeyType="send"
              onSubmitEditing={askTyped}
            />
          </View>
          <TouchableOpacity
            style={[styles.sendBtn, (busy || !text.trim()) && styles.sendBtnOff]}
            onPress={askTyped}
            disabled={busy || !text.trim()}
            accessibilityLabel="보내기"
          >
            <Ionicons name="arrow-up" size={20} color={COLORS.white} />
          </TouchableOpacity>
        </View>
      }
    >
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {turns.length === 0 ? (
          <View style={styles.presets}>
            {PRESETS.map((p) => (
              <TouchableOpacity
                key={p.label}
                style={styles.preset}
                onPress={() => ask(p.label, p.ask(asanaName))}
                activeOpacity={0.7}
              >
                <Text style={styles.presetText}>{p.label}</Text>
                <Ionicons name="chevron-forward" size={14} color={COLORS.textMuted} />
              </TouchableOpacity>
            ))}
            <Text style={styles.note}>
              코치는 내 수련 기록과 몸 상태를 함께 보고 답해요. 의료 상담은 아니에요.
            </Text>
          </View>
        ) : null}

        {turns.map((t, i) => (
          <View key={i} style={styles.turn}>
            <View style={styles.qBubble}>
              <Text style={styles.qText}>{t.question}</Text>
            </View>
            {t.answer ? (
              <RevealText text={t.answer} style={styles.aText} onStep={toEnd} />
            ) : t.failed ? (
              <Text style={styles.failText}>답을 받지 못했어요. 잠시 후 다시 물어봐 주세요.</Text>
            ) : (
              <ActivityIndicator color={COLORS.primary} style={styles.spinner} />
            )}
          </View>
        ))}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingBottom: SPACING.lg },
  presets: { gap: SPACING.sm },
  preset: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  presetText: { flex: 1, color: COLORS.text, fontSize: 14, fontFamily: FONT.sans },
  note: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontFamily: FONT.sansRegular,
    lineHeight: 17,
    marginTop: SPACING.sm,
  },
  turn: { marginBottom: SPACING.xl },
  qBubble: {
    alignSelf: "flex-end",
    maxWidth: "85%",
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 10,
    marginBottom: SPACING.md,
  },
  qText: { color: COLORS.white, fontSize: 14, fontFamily: FONT.sans, lineHeight: 20 },
  aText: { color: COLORS.text, fontSize: 15, fontFamily: FONT.sansRegular, lineHeight: 24 },
  failText: { color: COLORS.textSecondary, fontSize: 13, fontFamily: FONT.sansRegular },
  spinner: { alignSelf: "flex-start", marginTop: 4 },
  inputRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.primary,
  },
  sendBtnOff: { opacity: 0.35 },
});
