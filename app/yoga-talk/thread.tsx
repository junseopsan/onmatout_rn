import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { DetailHeader } from "../../components/ui/DetailHeader";
import { EditingBanner } from "../../components/ui/EditingBanner";
import { RenameDialog } from "../../components/ui/RenameDialog";
import { SessionRow } from "../../components/ui/SessionRow";
import { SideSheet } from "../../components/ui/SideSheet";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { FONT, TEXT } from "../../constants/Typography";
import { useAuth } from "../../hooks/useAuth";
import {
  yogaTalkApi,
  type TopicThreadSummary,
  type YogaTalkMessage,
  type YogaTalkThread,
} from "../../lib/api/yogaTalk";
import { supabase } from "../../lib/supabase";
import { RootStackParamList } from "../../navigation/types";
import { notifyYogaTalkRead } from "../../stores/yogaTalkBadgeStore";

type Nav = NativeStackNavigationProp<RootStackParamList>;
type R = RouteProp<RootStackParamList, "YogaTalkThread">;

function formatTime(ts: string) {
  const d = new Date(ts);
  const h = d.getHours();
  const m = d.getMinutes();
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
}

function formatDateLabel(ts: string) {
  const d = new Date(ts);
  return `${d.getFullYear()}.${(d.getMonth() + 1).toString().padStart(2, "0")}.${d.getDate().toString().padStart(2, "0")}`;
}

export default function YogaTalkThreadScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<R>();
  const { user } = useAuth();
  const [currentThreadId, setCurrentThreadId] = useState<string>(
    route.params.threadId,
  );
  const threadId = currentThreadId;

  // 대화를 연 채로 다른 대화의 알림을 눌렀을 때: 화면이 그대로이고 파라미터만 바뀌므로 따라간다
  useEffect(() => {
    setCurrentThreadId(route.params.threadId);
  }, [route.params.threadId]);

  const [thread, setThread] = useState<YogaTalkThread | null>(null);
  // 선생님이 보는 대화에서, 상대 수련생이 앱에 연결돼 있지 않으면 true
  const [peerUnlinked, setPeerUnlinked] = useState(false);
  const sendingRef = useRef(false);
  // 모드 전환이 없으므로 "이 스레드에서 내가 선생님 쪽인가"로 판단한다.
  // (선생님 계정도 다른 요가원에서는 수련생일 수 있음)
  const isTeacher = !!thread && !!user?.id && thread.teacher_id === user.id;
  // 헤더: 상대방 이름 + 역할(칩). peerName 파라미터가 있으면 깜빡임 없이 즉시 표시.
  const [headerName, setHeaderName] = useState<string | null>(
    route.params.peerName ?? null,
  );
  const [headerRole, setHeaderRole] = useState<string | null>(
    route.params.peerRole ?? null,
  );
  const [messages, setMessages] = useState<YogaTalkMessage[]>([]);
  const [editingMsg, setEditingMsg] = useState<YogaTalkMessage | null>(null);
  // 메시지별 도움됐어요: { [messageId]: { count, mine } }
  const [helpful, setHelpful] = useState<
    Record<string, { count: number; mine: boolean }>
  >({});
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState("");
  const listRef = useRef<FlatList<any>>(null);

  // 토픽 사이드바
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [topicThreads, setTopicThreads] = useState<TopicThreadSummary[]>([]);
  const [topicsLoading, setTopicsLoading] = useState(false);
  const [renaming, setRenaming] = useState<TopicThreadSummary | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [creatingNew, setCreatingNew] = useState(false);
  const [newTitleDraft, setNewTitleDraft] = useState("");

  const loadRef = useRef<() => Promise<void>>(async () => undefined);
  const load = async () => {
    try {
      const [threadRes, msgs] = await Promise.all([
        supabase
          .from("yoga_talk_threads")
          .select(
            "*, classes:class_id(title), student:student_profiles!yoga_talk_threads_student_id_fkey(name, user_id)",
          )
          .eq("id", threadId)
          .maybeSingle(),
        yogaTalkApi.listMessages(threadId),
      ]);
      const th = threadRes.data as any;
      if (th) {
        setThread(th as YogaTalkThread);
        // 보는 사람이 선생님(teacher_id===나)이면 상대는 수련생(칩 없음),
        // 아니면 상대는 선생님(선생님 칩).
        const viewerIsTeacher = th.teacher_id === user?.id;
        if (viewerIsTeacher) {
          const st = Array.isArray(th.student) ? th.student[0] : th.student;
          setHeaderName(st?.name ?? "수련생");
          setHeaderRole(null);
          // 앱에 연결되지 않은 수련생(미가입, 내보냄)에게는 메시지가 전달되지 않는다
          setPeerUnlinked(!st?.user_id);
        } else {
          const { data: tu } = await supabase
            .from("public_profiles")
            .select("name")
            .eq("user_id", th.teacher_id)
            .maybeSingle();
          setHeaderName((tu?.name as string) ?? "선생님");
          setHeaderRole("선생님");
        }
      }
      setMessages(msgs);
      await loadHelpful(msgs);
    } catch (e) {
      console.warn("[YogaTalk thread] failed", e);
    } finally {
      setLoading(false);
    }
  };

  loadRef.current = load;

  const loadHelpful = async (msgs: YogaTalkMessage[]) => {
    const teacherIds = msgs
      .filter((m) => m.sender_type === "teacher")
      .map((m) => m.id);
    if (teacherIds.length === 0) {
      setHelpful({});
      return;
    }
    try {
      const rows = await yogaTalkApi.listHelpful(teacherIds);
      const map: Record<string, { count: number; mine: boolean }> = {};
      for (const r of rows) {
        const cur = map[r.message_id] ?? { count: 0, mine: false };
        cur.count += 1;
        if (r.user_id === user?.id) cur.mine = true;
        map[r.message_id] = cur;
      }
      setHelpful(map);
    } catch {
      // 무시 (반응은 보조 기능)
    }
  };

  const toggleHelpful = async (messageId: string) => {
    if (!user?.id) return;
    const prev = helpful[messageId] ?? { count: 0, mine: false };
    // 낙관적 업데이트
    setHelpful((h) => ({
      ...h,
      [messageId]: {
        count: prev.count + (prev.mine ? -1 : 1),
        mine: !prev.mine,
      },
    }));
    try {
      await yogaTalkApi.toggleHelpful(messageId, user.id);
    } catch {
      setHelpful((h) => ({ ...h, [messageId]: prev })); // 롤백
    }
  };

  useEffect(() => {
    setLoading(true);
    load();
    // 읽음 표시
    yogaTalkApi
      .markThreadRead(threadId)
      .then(() => notifyYogaTalkRead())
      .catch(() => undefined);
    // threadId 변경 시에만 로드 (load는 매 렌더 재생성되어 의존성에서 의도적으로 제외)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threadId]);

  // 실시간: 이 대화의 새 메시지를 즉시 반영 (열어둔 채로 상대 메시지 수신)
  useEffect(() => {
    const channel = supabase
      .channel(`yoga_talk_thread:${threadId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "yoga_talk_messages",
          filter: `thread_id=eq.${threadId}`,
        },
        (payload) => {
          const m = payload.new as YogaTalkMessage;
          setMessages((prev) =>
            prev.some((x) => x.id === m.id) ? prev : [...prev, m],
          );
          // 상대가 보낸 메시지면 즉시 읽음 처리 (대화를 보고 있으므로)
          if (m.sender_id !== user?.id && AppState.currentState === "active") {
            yogaTalkApi
              .markThreadRead(threadId)
              .then(() => notifyYogaTalkRead())
              .catch(() => undefined);
          }
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [threadId, user?.id]);

  // 앱을 내렸다 올리면 그 사이 온 메시지는 실시간으로 다시 오지 않는다. 돌아올 때 다시 읽는다.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      loadRef.current();
      yogaTalkApi
        .markThreadRead(threadId)
        .then(() => notifyYogaTalkRead())
        .catch(() => undefined);
    });
    return () => sub.remove();
  }, [threadId]);

  const refreshTopics = async () => {
    if (!thread) return;
    setTopicsLoading(true);
    try {
      const list = await yogaTalkApi.listTopicThreads(
        thread.teacher_id,
        thread.student_id,
      );
      setTopicThreads(list);
    } catch (e) {
      console.warn("[YogaTalk thread] topics load failed", e);
    } finally {
      setTopicsLoading(false);
    }
  };

  const openSidebar = async () => {
    setSidebarOpen(true);
    refreshTopics();
  };

  const switchToThread = (newId: string) => {
    setSidebarOpen(false);
    if (newId === currentThreadId) return;
    setCurrentThreadId(newId);
  };

  const submitNewThread = async (rawTitle: string) => {
    if (!thread) return;
    const title = rawTitle.trim() || "새 대화";
    try {
      const created = await yogaTalkApi.createTopicThread({
        teacherUserId: thread.teacher_id,
        studentProfileId: thread.student_id,
        title,
      });
      setCreatingNew(false);
      setNewTitleDraft("");
      setSidebarOpen(false);
      setCurrentThreadId(created.id);
    } catch (e: any) {
      Alert.alert("실패", e?.message ?? "다시 시도해 주세요.");
    }
  };

  const submitRename = async (rawTitle: string) => {
    if (!renaming) return;
    try {
      await yogaTalkApi.renameThread(renaming.id, rawTitle);
      const wasCurrent = renaming.id === currentThreadId;
      setRenaming(null);
      refreshTopics();
      if (wasCurrent) load();
    } catch (e: any) {
      Alert.alert("실패", e?.message ?? "다시 시도해 주세요.");
    }
  };

  const isEdited = (m: YogaTalkMessage) =>
    !!m.updated_at &&
    new Date(m.updated_at).getTime() - new Date(m.created_at).getTime() > 2000;

  const onLongPressMsg = (m: YogaTalkMessage) => {
    Alert.alert("메시지", undefined, [
      { text: "수정", onPress: () => startEditMsg(m) },
      {
        text: "삭제",
        style: "destructive",
        onPress: () => confirmDeleteMsg(m),
      },
      { text: "취소", style: "cancel" },
    ]);
  };

  // 수정 모드 진입: 입력창에 기존 메시지를 채운다.
  const startEditMsg = (m: YogaTalkMessage) => {
    setEditingMsg(m);
    setInput(m.body);
  };

  const cancelEdit = () => {
    setEditingMsg(null);
    setInput("");
  };

  const confirmDeleteMsg = (m: YogaTalkMessage) => {
    Alert.alert("메시지 삭제", "이 메시지를 완전히 삭제할까요?", [
      { text: "취소", style: "cancel" },
      {
        text: "삭제",
        style: "destructive",
        onPress: async () => {
          try {
            await yogaTalkApi.deleteMessage(m.id);
            setMessages((prev) => prev.filter((x) => x.id !== m.id));
          } catch (e: any) {
            Alert.alert("실패", e?.message ?? "다시 시도해 주세요.");
          }
        },
      },
    ]);
  };

  const confirmDelete = (t: TopicThreadSummary) => {
    if (t.is_default) {
      Alert.alert("삭제 불가", "기본 대화는 삭제할 수 없어요.");
      return;
    }
    Alert.alert(
      "대화 삭제",
      `"${t.title}" 대화를 삭제할까요? 메시지 기록이 완전히 사라집니다.`,
      [
        { text: "취소", style: "cancel" },
        {
          text: "삭제",
          style: "destructive",
          onPress: async () => {
            try {
              await yogaTalkApi.deleteThread(t.id);
              if (t.id === currentThreadId) {
                // 기본 스레드로 자동 전환
                const remaining = topicThreads.filter((x) => x.id !== t.id);
                const fallback =
                  remaining.find((x) => x.is_default) ?? remaining[0];
                if (fallback) setCurrentThreadId(fallback.id);
              }
              refreshTopics();
            } catch (e: any) {
              Alert.alert("실패", e?.message ?? "다시 시도해 주세요.");
            }
          },
        },
      ],
    );
  };


  const handleSend = async () => {
    if (!user?.id || !input.trim()) return;
    const body = input.trim();

    // 수정 모드: 기존 메시지 본문 갱신
    if (editingMsg) {
      const m = editingMsg;
      if (body === m.body) {
        cancelEdit();
        return;
      }
      setSending(true);
      try {
        await yogaTalkApi.editMessage(m.id, body);
        const now = new Date().toISOString();
        setMessages((prev) =>
          prev.map((x) =>
            x.id === m.id ? { ...x, body, updated_at: now } : x,
          ),
        );
        cancelEdit();
      } catch (e: any) {
        Alert.alert("수정 실패", e?.message ?? "잠시 후 다시 시도해 주세요.");
      } finally {
        setSending(false);
      }
      return;
    }

    if (!thread || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    try {
      const sent = await yogaTalkApi.sendMessage({
        threadId,
        senderUserId: user.id,
        senderType: isTeacher ? "teacher" : "student",
        body,
      });
      // 보낸 메시지를 바로 붙인다. (보낸 뒤 목록을 다시 읽다가 실패하면, 보내졌는데도 "전송 실패"가 떴었다)
      setInput("");
      setMessages((prev) => (prev.some((x) => x.id === sent.id) ? prev : [...prev, sent]));
    } catch (e: any) {
      Alert.alert("전송 실패", e?.message ?? "잠시 후 다시 시도해 주세요.");
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  // Render with date headers
  const items: ({ kind: "date"; date: string } | { kind: "msg"; msg: YogaTalkMessage })[] = [];
  let lastDate = "";
  for (const m of messages) {
    const d = formatDateLabel(m.created_at);
    if (d !== lastDate) {
      items.push({ kind: "date", date: d });
      lastDate = d;
    }
    items.push({ kind: "msg", msg: m });
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <DetailHeader
          onBack={() => navigation.goBack()}
          serif={false}
          title={headerName ?? "대화"}
        />
        <ActivityIndicator color={COLORS.accent} style={{ marginTop: 80 }} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <DetailHeader
        onBack={() => navigation.goBack()}
        serif={false}
        title={headerName ?? "대화"}
        titleChip={headerRole ?? undefined}
        trailingSlot={
          <TouchableOpacity
            onPress={openSidebar}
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
        <FlatList
          ref={listRef}
          contentContainerStyle={styles.listContent}
          data={items}
          onContentSizeChange={() =>
            listRef.current?.scrollToEnd({ animated: false })
          }
          keyExtractor={(it, idx) =>
            it.kind === "date" ? `date-${it.date}` : `msg-${it.msg.id}-${idx}`
          }
          renderItem={({ item }) => {
            if (item.kind === "date") {
              return (
                <View style={styles.dateRow}>
                  <Text style={styles.dateText}>{item.date}</Text>
                </View>
              );
            }
            const m = item.msg;
            const fromMe =
              (isTeacher && m.sender_type === "teacher") ||
              (!isTeacher && m.sender_type === "student");
            const h = helpful[m.id] ?? { count: 0, mine: false };
            // 선생님 메시지에만 노출: 수련생은 항상(누를 수 있게), 선생님은 카운트 있을 때만
            const showHelpful =
              m.sender_type === "teacher" && (!isTeacher || h.count > 0);
            return (
              <View style={fromMe ? styles.msgRight : styles.msgLeft}>
                <View
                  style={[
                    styles.bubbleRow,
                    fromMe ? styles.bubbleRight : styles.bubbleLeft,
                  ]}
                >
                  <Pressable
                    onLongPress={
                      m.sender_id === user?.id
                        ? () => onLongPressMsg(m)
                        : undefined
                    }
                    delayLongPress={300}
                    style={[
                      styles.bubble,
                      fromMe ? styles.bubbleMe : styles.bubbleOther,
                    ]}
                  >
                    <Text
                      style={[
                        styles.bubbleText,
                        fromMe ? styles.bubbleTextMe : styles.bubbleTextOther,
                      ]}
                    >
                      {m.body}
                    </Text>
                  </Pressable>
                  <Text style={styles.bubbleTime}>
                    {formatTime(m.created_at)}
                    {isEdited(m) ? " (수정됨)" : ""}
                  </Text>
                </View>
                {showHelpful ? (
                  <TouchableOpacity
                    style={[styles.helpfulChip, h.mine && styles.helpfulChipOn]}
                    onPress={isTeacher ? undefined : () => toggleHelpful(m.id)}
                    disabled={isTeacher}
                    activeOpacity={isTeacher ? 1 : 0.7}
                  >
                    <Ionicons
                      name="thumbs-up"
                      size={11}
                      color={h.mine ? COLORS.accent : COLORS.textMuted}
                    />
                    <Text
                      style={[
                        styles.helpfulText,
                        h.mine && { color: COLORS.accent },
                      ]}
                    >
                      도움됐어요{h.count > 0 ? ` ${h.count}` : ""}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            );
          }}
        />

        {editingMsg ? (
          <EditingBanner body={editingMsg.body} onCancel={cancelEdit} />
        ) : null}

        {peerUnlinked && isTeacher ? (
          <View style={styles.unlinkedBar}>
            <Text style={styles.unlinkedText}>
              앱에 연결되지 않은 수련생이에요. 초대를 받아 연결하면 다시 대화할 수 있어요.
            </Text>
          </View>
        ) : (
          <View style={styles.inputBar}>
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder={editingMsg ? "메시지 수정" : "메시지 입력"}
              placeholderTextColor={COLORS.textMuted}
              style={styles.input}
              multiline
              maxLength={2000}
            />
            <TouchableOpacity
              style={[styles.sendBtn, !input.trim() && { opacity: 0.4 }]}
              onPress={handleSend}
              disabled={!input.trim() || sending}
              activeOpacity={0.8}
            >
              <Ionicons
                name={editingMsg ? "checkmark" : "send"}
                size={16}
                color={COLORS.white}
              />
            </TouchableOpacity>
          </View>
        )}
      </KeyboardAvoidingView>

      <SideSheet
        visible={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        title="대화함"
        actionLabel="새 대화"
        onActionPress={() => {
          setSidebarOpen(false);
          setTimeout(() => {
            setNewTitleDraft("");
            setCreatingNew(true);
          }, 250);
        }}
      >
        {topicsLoading && topicThreads.length === 0 ? (
          <ActivityIndicator color={COLORS.accent} style={{ marginTop: 24 }} />
        ) : topicThreads.length === 0 ? (
          <Text style={styles.sheetEmpty}>아직 대화가 없어요.</Text>
        ) : (
          <ScrollView showsVerticalScrollIndicator={false}>
            {topicThreads.map((t) => {
              const active = t.id === currentThreadId;
              return (
                <SessionRow
                  key={t.id}
                  iconName={
                    t.is_default
                      ? "chatbubbles"
                      : active
                        ? "chatbubble"
                        : "chatbubble-outline"
                  }
                  title={t.title}
                  badge={t.is_default ? "(기본)" : undefined}
                  subtitle={t.last_message_preview}
                  active={active}
                  onPress={() => switchToThread(t.id)}
                  onRename={() => {
                    setSidebarOpen(false);
                    setTimeout(() => {
                      setRenaming(t);
                      setRenameDraft(t.title);
                    }, 250);
                  }}
                  onDelete={t.is_default ? undefined : () => confirmDelete(t)}
                />
              );
            })}
          </ScrollView>
        )}
      </SideSheet>

      <RenameDialog
        visible={creatingNew}
        title="새 대화 시작"
        placeholder="대화 주제 (예: 부상 상담, 시퀀스 질문)"
        initialValue={newTitleDraft}
        saveLabel="시작"
        onCancel={() => setCreatingNew(false)}
        onSubmit={submitNewThread}
      />

      <RenameDialog
        visible={!!renaming}
        title="대화 제목 변경"
        placeholder="제목을 입력하세요"
        initialValue={renameDraft}
        onCancel={() => setRenaming(null)}
        onSubmit={submitRename}
      />

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  listContent: { padding: SPACING.lg, paddingBottom: SPACING.lg },
  dateRow: { alignItems: "center", marginVertical: SPACING.sm },
  dateText: {
    ...TEXT.micro,
    color: COLORS.textMuted,
    fontSize: 11,
    backgroundColor: COLORS.surfaceDark,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  msgLeft: { alignItems: "flex-start" },
  msgRight: { alignItems: "flex-end" },
  helpfulChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginTop: 2,
    marginHorizontal: 4,
  },
  helpfulChipOn: {
    backgroundColor: "rgba(255, 255, 255, 0.07)",
    borderColor: COLORS.accent,
  },
  helpfulText: { color: COLORS.textMuted, fontSize: 11, fontFamily: FONT.sansBold },
  bubbleRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 6,
    marginVertical: 3,
  },
  bubbleLeft: { justifyContent: "flex-start" },
  bubbleRight: {
    justifyContent: "flex-end",
    flexDirection: "row-reverse",
  },
  bubble: {
    maxWidth: "78%",
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 16,
  },
  bubbleOther: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bubbleMe: {
    backgroundColor: COLORS.primary,
    borderTopRightRadius: 4,
  },
  bubbleText: { ...TEXT.body, lineHeight: 21 },
  bubbleTextOther: { color: COLORS.text },
  bubbleTextMe: { color: COLORS.white },
  bubbleTime: { ...TEXT.micro, color: COLORS.textMuted, fontSize: 10 },
  unlinkedBar: {
    paddingHorizontal: SPACING.gutter,
    paddingVertical: SPACING.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  unlinkedText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontFamily: FONT.sansRegular,
    lineHeight: 19,
    textAlign: "center",
  },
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
  closedBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    padding: SPACING.md,
    backgroundColor: COLORS.surfaceDark,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  closedText: { ...TEXT.caption, color: COLORS.textMuted },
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
