import { Ionicons } from "@expo/vector-icons";
import { RouteProp, useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { PersonMenu } from "../../components/dm/PersonMenu";
import { Avatar } from "../../components/ui/Avatar";
import { Button } from "../../components/ui/Button";
import { DetailHeader } from "../../components/ui/DetailHeader";
import { LoadingDots } from "../../components/ui/LoadingDots";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { FONT, TEXT } from "../../constants/Typography";
import { useNotification } from "../../contexts/NotificationContext";
import { useAuth } from "../../hooks/useAuth";
import { dmApi, type DmMessage, type DmThreadState } from "../../lib/api/dm";
import { supabase } from "../../lib/supabase";
import { RootStackParamList } from "../../navigation/types";
import { notifyYogaTalkRead } from "../../stores/yogaTalkBadgeStore";

type Nav = NativeStackNavigationProp<RootStackParamList>;
type R = RouteProp<RootStackParamList, "DmThread">;

const clock = (iso: string) => {
  const d = new Date(iso);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0");
  return `${h < 12 ? "오전" : "오후"} ${h % 12 === 0 ? 12 : h % 12}:${m}`;
};
const dayLabel = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
};

// 수련자끼리의 1:1 대화.
// 요청 상태: 요청한 사람은 첫 인사 한마디만 보낼 수 있고, 받은 사람이 받거나 답하면 대화가 열린다.
export default function DmThreadScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<R>();
  const { threadId } = route.params;
  const { user } = useAuth();
  const { showSnackbar } = useNotification();
  const me = user?.id;

  const [thread, setThread] = useState<DmThreadState | null>(null);
  const [peerId, setPeerId] = useState<string | null>(route.params.peerId ?? null);
  const [peerName, setPeerName] = useState(route.params.peerName ?? "");
  const [peerAvatar, setPeerAvatar] = useState<string | null>(null);
  const [messages, setMessages] = useState<DmMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const listRef = useRef<FlatList<DmMessage>>(null);

  const refreshThread = useCallback(async () => {
    const t = await dmApi.getThread(threadId).catch(() => null);
    if (!t) return null;
    setThread({ id: t.id, status: t.status, requested_by: t.requested_by });
    const peer = t.user_lo === me ? t.user_hi : t.user_lo;
    setPeerId(peer);
    return peer;
  }, [threadId, me]);

  const load = useCallback(async () => {
    try {
      const [peer, list] = await Promise.all([refreshThread(), dmApi.listMessages(threadId)]);
      setMessages(list);
      if (peer === null) {
        // 상대가 나갔거나 지워진 대화
        showSnackbar("더 이상 없는 대화예요.", "info");
        navigation.goBack();
        return;
      }
      dmApi.markRead(threadId).then(notifyYogaTalkRead);
      dmApi
        .profile(peer)
        .then((p) => {
          if (!p) return;
          if (p.name?.trim()) setPeerName(p.name.trim());
          setPeerAvatar(p.avatar_url);
        })
        .catch(() => {});
    } finally {
      setLoading(false);
    }
  }, [threadId, refreshThread, navigation, showSnackbar]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // 새 메시지를 바로 받는다
  useEffect(() => {
    const ch = supabase
      .channel(`dm-${threadId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "dm_messages", filter: `thread_id=eq.${threadId}` },
        (payload) => {
          const m = payload.new as DmMessage;
          setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
          if (m.sender_id !== me) {
            dmApi.markRead(threadId).then(notifyYogaTalkRead);
            refreshThread();
          }
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [threadId, me, refreshThread]);

  const pending = thread?.status === "pending";
  const iRequested = thread?.requested_by === me;
  // 요청한 사람은 받기 전까지 한마디만
  const waiting = pending && iRequested && messages.length > 0;
  const incoming = pending && !iRequested;

  const send = async () => {
    const body = input.trim();
    if (!body || sending || waiting) return;
    setSending(true);
    try {
      const m = await dmApi.send(threadId, body);
      setInput("");
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
      if (incoming) refreshThread();
    } catch {
      showSnackbar("보내지 못했어요.", "error");
      refreshThread();
    } finally {
      setSending(false);
    }
  };

  const accept = async () => {
    setBusy(true);
    try {
      await dmApi.accept(threadId);
      await refreshThread();
    } catch {
      showSnackbar("받지 못했어요.", "error");
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    setBusy(true);
    try {
      await dmApi.leave(threadId);
      notifyYogaTalkRead();
      navigation.goBack();
    } catch {
      showSnackbar("나가지 못했어요.", "error");
      setBusy(false);
    }
  };

  const name = peerName || "수련자";

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <DetailHeader
        onBack={() => navigation.goBack()}
        title={name}
        serif={false}
        trailing={
          peerId ? { kind: "icon", icon: "ellipsis-horizontal", onPress: () => setMenuOpen(true) } : undefined
        }
      />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
        keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}
      >
        {loading ? (
          <View style={styles.fill}>
            <LoadingDots />
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(m) => m.id}
            contentContainerStyle={styles.list}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
            ListHeaderComponent={
              <TouchableOpacity
                style={styles.peer}
                activeOpacity={0.8}
                onPress={() => peerId && navigation.navigate("PractitionerProfile", { userId: peerId })}
              >
                <Avatar name={name} colorKey={peerId ?? name} avatarUrl={peerAvatar} size={64} />
                <Text style={styles.peerName}>{name}</Text>
                <Text style={styles.peerLink}>프로필 보기</Text>
              </TouchableOpacity>
            }
            renderItem={({ item, index }) => {
              const mine = item.sender_id === me;
              const prev = messages[index - 1];
              const newDay = !prev || dayLabel(prev.created_at) !== dayLabel(item.created_at);
              return (
                <View>
                  {newDay ? <Text style={styles.day}>{dayLabel(item.created_at)}</Text> : null}
                  <View style={[styles.row, mine ? styles.rowMine : styles.rowOther]}>
                    {mine ? <Text style={styles.time}>{clock(item.created_at)}</Text> : null}
                    <View style={[styles.bubble, mine ? styles.bubbleMe : styles.bubbleOther]}>
                      <Text style={[styles.bubbleText, { color: mine ? COLORS.white : COLORS.text }]}>
                        {item.body}
                      </Text>
                    </View>
                    {mine ? null : <Text style={styles.time}>{clock(item.created_at)}</Text>}
                  </View>
                </View>
              );
            }}
          />
        )}

        {incoming ? (
          <View style={styles.notice}>
            <Text style={styles.noticeText}>{name} 님이 대화를 요청했어요.</Text>
            <View style={styles.noticeBtns}>
              <Button title="거절" variant="secondary" size="small" onPress={leave} disabled={busy} style={{ flex: 1 }} />
              <Button title="받기" size="small" onPress={accept} loading={busy} style={{ flex: 1 }} />
            </View>
          </View>
        ) : pending && iRequested ? (
          <View style={styles.notice}>
            <Text style={styles.noticeText}>
              {waiting
                ? "요청을 보냈어요. 상대가 받으면 이어서 대화할 수 있어요."
                : "첫 인사를 보내면 대화 요청이 전달돼요. 받기 전에는 한마디만 보낼 수 있어요."}
            </Text>
          </View>
        ) : null}

        {waiting ? null : (
          <View style={styles.inputBar}>
            <TextInput
              style={styles.input}
              value={input}
              onChangeText={setInput}
              placeholder={pending && iRequested ? "첫 인사를 적어 주세요" : "메시지 입력"}
              placeholderTextColor={COLORS.textSecondary}
              maxLength={2000}
              multiline
            />
            <TouchableOpacity
              style={[styles.sendBtn, !input.trim() && { opacity: 0.4 }]}
              onPress={send}
              disabled={!input.trim() || sending}
              accessibilityLabel="보내기"
            >
              <Ionicons name="arrow-up" size={20} color={COLORS.white} />
            </TouchableOpacity>
          </View>
        )}
      </KeyboardAvoidingView>

      {peerId ? (
        <PersonMenu
          visible={menuOpen}
          onClose={() => setMenuOpen(false)}
          userId={peerId}
          onBlocked={() => navigation.goBack()}
          onLeave={leave}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  fill: { flex: 1, alignItems: "center", justifyContent: "center" },
  list: { paddingHorizontal: SPACING.gutter, paddingBottom: SPACING.md, flexGrow: 1 },
  peer: { alignItems: "center", paddingVertical: SPACING.xl, gap: 6 },
  peerName: { color: COLORS.text, fontSize: 16, fontFamily: FONT.sansSemiBold, marginTop: 4 },
  peerLink: { color: COLORS.textSecondary, fontSize: 12, fontFamily: FONT.sansRegular },
  day: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontFamily: FONT.sansRegular,
    textAlign: "center",
    marginVertical: SPACING.md,
  },
  row: { flexDirection: "row", alignItems: "flex-end", gap: 6, marginBottom: SPACING.sm },
  rowMine: { justifyContent: "flex-end" },
  rowOther: { justifyContent: "flex-start" },
  bubble: { maxWidth: "76%", paddingHorizontal: 14, paddingVertical: 9, borderRadius: 16 },
  bubbleOther: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bubbleMe: { backgroundColor: COLORS.primary, borderTopRightRadius: 4 },
  bubbleText: { ...TEXT.body, lineHeight: 21 },
  time: { color: COLORS.textMuted, fontSize: 10, fontFamily: FONT.sansRegular },
  notice: {
    paddingHorizontal: SPACING.gutter,
    paddingVertical: SPACING.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
    gap: SPACING.sm,
  },
  noticeText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 20,
    fontFamily: FONT.sansRegular,
    textAlign: "center",
  },
  noticeBtns: { flexDirection: "row", gap: SPACING.sm },
  inputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: SPACING.sm,
    paddingHorizontal: SPACING.gutter,
    paddingVertical: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  input: {
    flex: 1,
    maxHeight: 120,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    color: COLORS.text,
    ...TEXT.body,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
});
