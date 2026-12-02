import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { DetailHeader } from "../../components/ui/DetailHeader";
import { IconBadge } from "../../components/ui/IconBadge";
import { OmIcon } from "../../components/ui/OmIcon";
import { RenameDialog } from "../../components/ui/RenameDialog";
import { SessionRow } from "../../components/ui/SessionRow";
import { SideSheet } from "../../components/ui/SideSheet";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { FONT, TEXT } from "../../constants/Typography";
import { useAuth } from "../../hooks/useAuth";
import { useRoles } from "../../hooks/useRoles";
import { yogaAIApi, type YogaAskResponse } from "../../lib/api/yogaAI";
import { RootStackParamList } from "../../navigation/types";
import { shortDate } from "../../lib/utils/date";
import { SendBodySummarySheet } from "../../components/record/SendBodySummarySheet";
import { useStudentStudios } from "../../hooks/useStudentStudios";
import { Button } from "../../components/ui/Button";
import { RevealText } from "../../components/ui/RevealText";

type Nav = NativeStackNavigationProp<RootStackParamList>;
type R = RouteProp<RootStackParamList, "YogaAiAssistant">;

// 추천 질문 풀 — 테마 다양성 + 시간대(time) / 선생님 전용(role) 가중
type Suggestion = {
  q: string;
  theme: "me" | "align" | "breath" | "safety" | "sequence" | "calm" | "teach";
  time?: "morning" | "evening";
  role?: "teacher";
};

// 내 기록을 보고 답하는 질문. 추천 질문의 앞 두 개는 항상 여기서 나온다.
const COACH_QUESTIONS: string[] = [
  "최근 내 수련을 보고 한마디 해 주세요",
  "요즘 자주 불편했던 부위를 위한 수련을 추천해 주세요",
  "내 기록을 보고 이번 주 수련을 제안해 주세요",
  "최근에 덜 수련한 부분이 있다면 알려 주세요",
  "오늘 컨디션에 맞는 가벼운 수련을 알려 주세요",
];

const SUGGESTION_POOL: Suggestion[] = [
  // 정렬
  { q: "다운독 자세 정렬 팁이 궁금해요", theme: "align" },
  { q: "전사 자세에서 무릎 정렬은 어떻게 하나요?", theme: "align" },
  { q: "어깨서기를 안전하게 하는 법", theme: "align" },
  { q: "거북목 완화에 좋은 자세 알려줘", theme: "align" },
  // 호흡
  { q: "초보자에게 좋은 호흡법은?", theme: "breath" },
  { q: "우짜이 호흡은 어떻게 하나요?", theme: "breath" },
  { q: "긴장될 때 진정되는 호흡법", theme: "breath", time: "evening" },
  // 통증/안전
  { q: "허리 통증이 있을 때 피해야 할 자세는?", theme: "safety" },
  { q: "손목이 아플 때 대체 동작이 있을까요?", theme: "safety" },
  { q: "무릎이 약한데 할 수 있는 자세 추천", theme: "safety" },
  // 시퀀스
  { q: "30분 모닝 시퀀스 추천", theme: "sequence", time: "morning" },
  { q: "활력을 주는 아침 플로우 알려줘", theme: "sequence", time: "morning" },
  { q: "자기 전 이완 시퀀스 추천", theme: "sequence", time: "evening" },
  { q: "하루를 마무리하는 스트레칭", theme: "sequence", time: "evening" },
  { q: "굳은 햄스트링을 푸는 시퀀스", theme: "sequence" },
  // 이완/명상
  { q: "수면에 도움되는 호흡과 자세", theme: "calm", time: "evening" },
  { q: "5분 짧은 명상 가이드", theme: "calm" },
  { q: "집중이 안 될 때 도움되는 명상", theme: "calm" },
  // 선생님 전용
  { q: "초급반 60분 시퀀스 설계 팁", theme: "teach", role: "teacher" },
  { q: "다운독 정렬을 쉽게 설명하는 큐잉", theme: "teach", role: "teacher" },
  { q: "부상 있는 수련생에게 줄 대체 동작", theme: "teach", role: "teacher" },
  {
    q: "수업 분위기를 차분하게 만드는 법",
    theme: "teach",
    role: "teacher",
    time: "evening",
  },
  { q: "수련생에게 좋은 호흡 안내 표현", theme: "teach", role: "teacher" },
];

// 역할 필터 + 시간대 가중 + 셔플 → 테마가 겹치지 않게 4개
function pickSuggestions(isTeacher: boolean, hour: number): string[] {
  const mine = [...COACH_QUESTIONS].sort(() => Math.random() - 0.5).slice(0, 2);
  return [...mine, ...pickGeneral(isTeacher, hour).slice(0, 2)];
}

function pickGeneral(isTeacher: boolean, hour: number): string[] {
  const slot: "morning" | "evening" | null =
    hour < 11 ? "morning" : hour >= 18 ? "evening" : null;
  const scored = SUGGESTION_POOL.filter((p) =>
    p.role === "teacher" ? isTeacher : true,
  )
    .map((p) => ({
      p,
      score: (slot && p.time === slot ? 1 : 0) + Math.random(),
    }))
    .sort((a, b) => b.score - a.score);

  const picked: Suggestion[] = [];
  const themes = new Set<string>();
  // 1차: 테마 중복 없이
  for (const { p } of scored) {
    if (picked.length >= 4) break;
    if (themes.has(p.theme)) continue;
    picked.push(p);
    themes.add(p.theme);
  }
  // 2차: 모자라면 채우기
  for (const { p } of scored) {
    if (picked.length >= 4) break;
    if (!picked.includes(p)) picked.push(p);
  }
  return picked.map((p) => p.q);
}

type Turn = {
  question: string;
  response?: YogaAskResponse;
  error?: string;
  rating?: 1 | -1;
  /** 방금 받은 답이면 문장 단위로 떠오르게 보여 준다 (지난 대화는 바로 전부 보인다) */
  fresh?: boolean;
};

function uuid(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// 마크다운 강조 표기(**, *, __, ##) 제거 — RN 기본 Text 는 마크다운 렌더 안 함
function stripMarkdown(s: string): string {
  if (!s) return s;
  return s
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1$2")
    .replace(/^#{1,6}\s+/gm, "");
}

function logsToTurns(logs: any[]): Turn[] {
  return logs.map((l: any) => ({
    question: l.question,
    response: {
      answer: l.answer ?? "",
      sources: [],
      safety_notice_required: !!l.safety_notice_required,
      should_recommend_teacher: !!l.should_recommend_teacher,
      log_id: l.id ?? null,
    },
    rating: l.rating === 1 ? 1 : l.rating === -1 ? -1 : undefined,
  }));
}

type Session = {
  threadId: string;
  firstQuestion: string;
  title: string;
  lastAt: string;
  count: number;
};

export default function YogaTalkAiAssistantScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<R>();
  const { user } = useAuth();
  const { isTeacher } = useRoles();
  const { memberships } = useStudentStudios();
  const [summaryOpen, setSummaryOpen] = useState(false);
  const initialQuestion = route.params?.initialQuestion;
  // 진입할 때마다 시간대/역할 기반으로 셔플된 추천 질문 4개
  const suggestions = useMemo(
    () => pickSuggestions(isTeacher, new Date().getHours()),
    [isTeacher],
  );
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [sessions, setSessions] = useState<Session[]>([]);
  // useState 초기값을 즉시 uuid 로 — 진입 직후 메시지 전송해도 thread_id 가 null 로 새지 않게
  const [currentThreadId, setCurrentThreadId] = useState<string>(() => uuid());
  const [sessionSheetOpen, setSessionSheetOpen] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const autoSentRef = useRef(false);

  // 초기 진입: 항상 새 대화 화면. 세션 목록은 메뉴에서 볼 수 있게 백그라운드 로드.
  useEffect(() => {
    if (!user?.id) {
      setHistoryLoading(false);
      return;
    }
    let mounted = true;
    yogaAIApi
      .listMySessions(user.id)
      .then((list) => {
        if (!mounted) return;
        setSessions(list);
      })
      .catch((e) => console.warn("[AI] sessions load failed", e))
      .finally(() => mounted && setHistoryLoading(false));
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const refreshSessions = async () => {
    if (!user?.id) return;
    try {
      const list = await yogaAIApi.listMySessions(user.id);
      setSessions(list);
    } catch {
      // ignore
    }
  };

  const openSession = async (threadId: string) => {
    if (!user?.id) return;
    setSessionSheetOpen(false);
    if (threadId === currentThreadId) return;
    setCurrentThreadId(threadId);
    setTurns([]);
    setHistoryLoading(true);
    try {
      const logs = await yogaAIApi.listLogsForThread(user.id, threadId);
      setTurns(logsToTurns(logs));
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 80);
    } catch (e) {
      console.warn("[AI] open session failed", e);
    } finally {
      setHistoryLoading(false);
    }
  };

  const startNewSession = () => {
    setSessionSheetOpen(false);
    setCurrentThreadId(uuid());
    setTurns([]);
  };

  const [renamingSession, setRenamingSession] = useState<Session | null>(null);
  const [renameDraft, setRenameDraft] = useState("");

  const openRename = (s: Session) => {
    setSessionSheetOpen(false);
    // 시트가 닫히는 애니메이션 끝난 뒤 rename 모달 표시
    setTimeout(() => {
      setRenamingSession(s);
      setRenameDraft(s.title);
    }, 250);
  };

  const submitRename = async (value: string) => {
    if (!user?.id || !renamingSession) return;
    try {
      await yogaAIApi.updateSessionTitle(
        user.id,
        renamingSession.threadId,
        value,
      );
      setRenamingSession(null);
      await refreshSessions();
    } catch (e: any) {
      Alert.alert("실패", e?.message ?? "다시 시도해 주세요.");
    }
  };

  const confirmDelete = (s: Session) => {
    Alert.alert(
      "대화 삭제",
      `"${s.title}" 대화를 삭제할까요? 메시지 기록이 완전히 사라집니다.`,
      [
        { text: "취소", style: "cancel" },
        {
          text: "삭제",
          style: "destructive",
          onPress: async () => {
            if (!user?.id) return;
            try {
              await yogaAIApi.deleteSession(user.id, s.threadId);
              // 현재 보고 있는 세션이 삭제됐다면 새 세션으로 전환
              if (s.threadId === currentThreadId) {
                setCurrentThreadId(uuid());
                setTurns([]);
              }
              await refreshSessions();
            } catch (e: any) {
              Alert.alert("삭제 실패", e?.message ?? "다시 시도해 주세요.");
            }
          },
        },
      ],
    );
  };

  useEffect(() => {
    if (initialQuestion && !autoSentRef.current) {
      autoSentRef.current = true;
      setInput(initialQuestion);
      // 다음 tick 에 자동 전송
      setTimeout(() => {
        handleAskWith(initialQuestion);
      }, 100);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuestion]);

  // 대화 중 뒤로가기는 AI 상담 홈(추천 질문 화면)으로, 홈에서 뒤로가기는 이전 화면으로.
  // 단, 아사나 등에서 질문을 들고 진입한 경우(initialQuestion)는 기존대로 빠져나감.
  useEffect(() => {
    if (initialQuestion) return;
    const unsub = navigation.addListener("beforeRemove", (e) => {
      if (turns.length === 0) return;
      (e as unknown as { preventDefault: () => void }).preventDefault();
      setTurns([]);
      setCurrentThreadId(uuid());
    });
    return unsub;
  }, [navigation, turns.length, initialQuestion]);

  const handleAskWith = async (q: string) => {
    if (!q || busy) return;
    setBusy(true);
    setInput("");
    const turnIndex = turns.length;
    // 빈 thread (이전 대화 가상 세션) 이거나 미정이면 새 thread 생성
    let tid = currentThreadId;
    if (!tid || tid === "") {
      tid = uuid();
      setCurrentThreadId(tid);
    }
    setTurns((prev) => [...prev, { question: q }]);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
    try {
      const res = await yogaAIApi.ask({
        question: q,
        threadId: tid,
      });
      setTurns((prev) => {
        const copy = [...prev];
        copy[turnIndex] = { question: q, response: res, fresh: true };
        return copy;
      });
      // 매번 세션 목록 갱신 (마지막 활동 시간/카운트 업데이트)
      refreshSessions();
    } catch (e: any) {
      const msg = e?.message ?? "답변 생성 중 오류가 발생했어요.";
      setTurns((prev) => {
        const copy = [...prev];
        copy[turnIndex] = { question: q, error: msg };
        return copy;
      });
      Alert.alert("실패", msg);
    } finally {
      setBusy(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    }
  };

  const handleAsk = () => handleAskWith(input.trim());

  const rateAnswer = async (turnIndex: number, rating: 1 | -1) => {
    const t = turns[turnIndex];
    if (!t?.response?.log_id) return;
    const newRating = t.rating === rating ? undefined : rating;
    // 로컬 우선 업데이트
    setTurns((prev) => {
      const copy = [...prev];
      copy[turnIndex] = { ...copy[turnIndex], rating: newRating };
      return copy;
    });
    try {
      await yogaAIApi.rateAnswer(t.response.log_id, newRating ?? (0 as any));
    } catch {
      // 실패 시 롤백 — 사용자엔 알리지 않음
      setTurns((prev) => {
        const copy = [...prev];
        copy[turnIndex] = { ...copy[turnIndex], rating: t.rating };
        return copy;
      });
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <DetailHeader
        onBack={() => navigation.goBack()}
        title="AI 상담"
        serif={false}
        eyebrow="Beta"
        trailingSlot={
          <TouchableOpacity
            onPress={() => {
              refreshSessions();
              setSessionSheetOpen(true);
            }}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            style={styles.sidebarBtn}
          >
            <MaterialCommunityIcons
              name="dock-left"
              size={22}
              color={COLORS.text}
            />
          </TouchableOpacity>
        }
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {turns.length === 0 && !historyLoading ? (
            <View style={styles.intro}>
              <View style={styles.introIcon}>
                <OmIcon size={52} color={COLORS.white} />
              </View>
              <Text style={styles.introText}>
                내 수련 기록과 몸 상태를 보고 답해 드려요.{"\n"}
                몸 상태를 꾸준히 기록할수록 더 맞는 이야기를 들을 수 있어요.
              </Text>
              <View style={styles.suggestionList}>
                {suggestions.map((q) => (
                  <TouchableOpacity
                    key={q}
                    style={styles.suggestion}
                    onPress={() => handleAskWith(q)}
                    activeOpacity={0.7}
                  >
                    <IconBadge
                      name="bulb-outline"
                      size={28}
                      color={COLORS.primary}
                    />
                    <Text style={styles.suggestionText}>{q}</Text>
                    <Ionicons
                      name="chevron-forward"
                      size={14}
                      color={COLORS.textMuted}
                    />
                  </TouchableOpacity>
                ))}
              </View>
              {memberships.length > 0 ? (
                <Button
                  title="최근 몸 상태를 선생님께 보내기"
                  variant="secondary"
                  onPress={() => setSummaryOpen(true)}
                  prefix={<Ionicons name="paper-plane-outline" size={16} color={COLORS.text} />}
                  style={{ alignSelf: "stretch", marginTop: SPACING.md }}
                />
              ) : null}
              <View style={styles.disclaimerRow}>
                <Ionicons
                  name="information-circle-outline"
                  size={12}
                  color={COLORS.textSecondary}
                />
                <Text style={styles.disclaimerText}>
                  AI 답변은 의료 상담이 아니에요. 통증이나 부상은 선생님, 의료진과 상의해 주세요.
                </Text>
              </View>
            </View>
          ) : null}

          {turns.map((t, idx) => (
            <View key={idx} style={styles.turn}>
              <View style={styles.qBubbleRow}>
                <View style={styles.qBubble}>
                  <Text style={styles.qText}>{t.question}</Text>
                </View>
              </View>

              {t.response ? (
                <View style={styles.aRow}>
                  <View style={styles.aAvatar}>
                    <OmIcon size={22} color={COLORS.white} />
                  </View>
                  <View style={styles.aContent}>
                    {t.response.safety_notice_required ? (
                      <View style={styles.safetyBanner}>
                        <Ionicons
                          name="warning-outline"
                          size={14}
                          color={COLORS.warning}
                        />
                        <Text style={styles.safetyText}>
                          통증, 부상, 만성질환 관련 질문이에요. 정확한 판단은
                          선생님/의료진과 상담하세요.
                        </Text>
                      </View>
                    ) : null}
                    <RevealText
                      text={stripMarkdown(t.response.answer)}
                      animate={!!t.fresh}
                      style={styles.aText}
                      onStep={() => scrollRef.current?.scrollToEnd({ animated: true })}
                    />
                    {t.response.sources.length > 0 ? (
                      <View style={styles.sourceRow}>
                        <Ionicons
                          name="book-outline"
                          size={11}
                          color={COLORS.textMuted}
                        />
                        {t.response.sources.map((s) => (
                          <View key={s.id} style={styles.sourceChip}>
                            <Text
                              style={styles.sourceChipText}
                              numberOfLines={1}
                            >
                              {s.title}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                    {t.response.log_id ? (
                      <View style={styles.feedbackRow}>
                        <TouchableOpacity
                          onPress={() => rateAnswer(idx, 1)}
                          style={[
                            styles.feedbackBtn,
                            t.rating === 1 && styles.feedbackBtnUpActive,
                          ]}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Ionicons
                            name="thumbs-up"
                            size={13}
                            color={
                              t.rating === 1 ? COLORS.success : COLORS.textMuted
                            }
                          />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => rateAnswer(idx, -1)}
                          style={[
                            styles.feedbackBtn,
                            t.rating === -1 && styles.feedbackBtnDownActive,
                          ]}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Ionicons
                            name="thumbs-down"
                            size={13}
                            color={
                              t.rating === -1 ? COLORS.error : COLORS.textMuted
                            }
                          />
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </View>
                </View>
              ) : t.error ? (
                <View style={styles.aRow}>
                  <View style={styles.aAvatar}>
                    <Ionicons name="alert" size={14} color={COLORS.error} />
                  </View>
                  <View style={[styles.aContent, styles.errorBubble]}>
                    <Text style={styles.errorText}>{t.error}</Text>
                  </View>
                </View>
              ) : (
                <View style={styles.aRow}>
                  <View style={styles.aAvatar}>
                    <OmIcon size={22} color={COLORS.white} />
                  </View>
                  <View style={styles.aLoading}>
                    <ActivityIndicator color={COLORS.primary} size="small" />
                    <Text style={styles.aLoadingText}>답변 작성 중…</Text>
                  </View>
                </View>
              )}
            </View>
          ))}
        </ScrollView>

        <View style={styles.inputBar}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="내 수련이나 몸 상태에 대해 물어보세요"
            placeholderTextColor={COLORS.textMuted}
            style={styles.input}
            multiline
            maxLength={1000}
            editable={!busy}
          />
          <TouchableOpacity
            style={[
              styles.sendBtn,
              (!input.trim() || busy) && { opacity: 0.4 },
            ]}
            onPress={handleAsk}
            disabled={!input.trim() || busy}
            activeOpacity={0.85}
          >
            {busy ? (
              <ActivityIndicator color={COLORS.white} size="small" />
            ) : (
              <Ionicons name="send" size={16} color={COLORS.white} />
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <SideSheet
        visible={sessionSheetOpen}
        onClose={() => setSessionSheetOpen(false)}
        title="대화함"
        actionLabel="새 대화"
        onActionPress={startNewSession}
      >
        <ScrollView showsVerticalScrollIndicator={false}>
          {sessions.length === 0 ? (
            <Text style={styles.sheetEmpty}>아직 기록된 대화가 없어요.</Text>
          ) : (
            sessions.map((s) => {
              const active = s.threadId === currentThreadId;
              const isLegacy = s.threadId === "";
              return (
                <SessionRow
                  key={s.threadId || "_legacy"}
                  iconName={active ? "chatbubble" : "chatbubble-outline"}
                  title={s.title}
                  subtitle={`${s.count}개 메시지, ${shortDate(s.lastAt)}`}
                  active={active}
                  onPress={() => openSession(s.threadId)}
                  onRename={isLegacy ? undefined : () => openRename(s)}
                  onDelete={() => confirmDelete(s)}
                />
              );
            })
          )}
        </ScrollView>
      </SideSheet>

      <RenameDialog
        visible={!!renamingSession}
        title="대화 제목 변경"
        placeholder="제목을 입력하세요"
        initialValue={renameDraft}
        onCancel={() => setRenamingSession(null)}
        onSubmit={submitRename}
      />
      <SendBodySummarySheet
        visible={summaryOpen}
        onClose={() => setSummaryOpen(false)}
        onSent={(threadId, studioName) =>
          navigation.navigate("YogaTalkThread", { threadId, peerName: studioName })
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.lg, paddingBottom: SPACING.lg },
  intro: {
    alignItems: "center",
    gap: 8,
    paddingVertical: SPACING.xl,
  },
  introIcon: {
    width: 64,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  introText: {
    color: COLORS.white,
    fontSize: 13,
    fontFamily: FONT.sansRegular,
    lineHeight: 20,
    textAlign: "center",
  },
  suggestionList: {
    width: "100%",
    gap: 8,
    marginTop: SPACING.lg,
  },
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
  suggestionText: {
    flex: 1,
    color: COLORS.text,
    fontSize: 13,
    fontFamily: FONT.sansSemiBold,
  },
  disclaimerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: SPACING.lg,
    paddingHorizontal: 4,
  },
  disclaimerText: {
    flex: 1,
    color: COLORS.textSecondary,
    fontSize: 11,
    fontFamily: FONT.sansRegular,
    lineHeight: 16,
  },
  turn: { marginBottom: SPACING.lg },
  qBubbleRow: { alignItems: "flex-end", marginBottom: SPACING.md },
  qBubble: {
    maxWidth: "85%",
    backgroundColor: COLORS.primary,
    borderRadius: 16,
    borderTopRightRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  qText: { ...TEXT.body, color: COLORS.white, lineHeight: 21 },
  aRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-start",
  },
  aAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(139, 92, 246, 0.16)",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  aContent: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderTopLeftRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: 8,
  },
  errorBubble: {
    borderColor: COLORS.error,
    backgroundColor: "rgba(248, 113, 113, 0.08)",
  },
  errorText: { color: COLORS.error, ...TEXT.body, lineHeight: 21 },
  aText: { ...TEXT.body, color: COLORS.text, lineHeight: 22 },
  safetyBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    padding: SPACING.sm,
    borderRadius: 8,
    backgroundColor: "rgba(245, 158, 11, 0.10)",
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.4)",
  },
  safetyText: {
    flex: 1,
    color: COLORS.warning,
    fontSize: 12,
    fontFamily: FONT.sansRegular,
    lineHeight: 18,
  },
  sourceRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
    alignItems: "center",
  },
  sourceChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceDark,
    maxWidth: 160,
  },
  sourceChipText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontFamily: FONT.sansSemiBold,
  },
  feedbackRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingTop: 6,
  },
  feedbackBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.surfaceDark,
  },
  feedbackBtnUpActive: {
    backgroundColor: "rgba(16, 185, 129, 0.18)",
  },
  feedbackBtnDownActive: {
    backgroundColor: "rgba(248, 113, 113, 0.18)",
  },
  aLoading: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderTopLeftRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  aLoadingText: { ...TEXT.caption, color: COLORS.textSecondary },
  inputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    padding: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  input: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === "ios" ? 10 : 6,
    maxHeight: 100,
    color: COLORS.text,
    ...TEXT.body,
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  sidebarBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetEmpty: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontFamily: FONT.sansRegular,
    textAlign: "center",
    paddingVertical: 24,
  },
});
