import { Ionicons } from "@expo/vector-icons";
import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "../../components/ui/Button";
import { DetailHeader } from "../../components/ui/DetailHeader";
import { Sheet } from "../../components/ui/Sheet";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { FONT, TEXT } from "../../constants/Typography";
import { useNotification } from "../../contexts/NotificationContext";
import {
  worryApi,
  worryErrorMessage,
  type WorryComment,
  type WorryPost,
  type WorryTarget,
} from "../../lib/api/worry";
import { timeAgo } from "../../lib/utils/date";
import { RootStackParamList } from "../../navigation/types";

type Nav = NativeStackNavigationProp<RootStackParamList>;
type R = RouteProp<RootStackParamList, "WorryPost">;

const REPORT_REASONS = ["욕설이나 비방", "광고나 도배", "개인 정보 노출", "위험한 조언", "기타"];

type MenuTarget = { type: WorryTarget; id: string; mine: boolean; isAi?: boolean };

function authorLabel(c: WorryComment): string {
  if (c.author_kind === "ai") return "AI 상담";
  if (c.is_mine) return "나";
  if (c.is_post_author) return "글쓴이";
  if (c.author_kind === "teacher") return "요가 선생님";
  return "익명의 수련자";
}

export default function WorryPostScreen() {
  const navigation = useNavigation<Nav>();
  const { postId } = useRoute<R>().params;
  const { showSnackbar } = useNotification();
  const [post, setPost] = useState<WorryPost | null>(null);
  const [comments, setComments] = useState<WorryComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  const [reporting, setReporting] = useState<MenuTarget | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, cs] = await Promise.all([worryApi.getPost(postId), worryApi.listComments(postId)]);
      setPost(p);
      setComments(cs);
    } catch {
      setPost(null);
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    load();
  }, [load]);

  const send = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      await worryApi.createComment(postId, body);
      setDraft("");
      await load();
    } catch (e) {
      showSnackbar(worryErrorMessage(e), "error");
    } finally {
      setSending(false);
    }
  };

  const askAi = async () => {
    if (aiLoading) return;
    setAiLoading(true);
    try {
      await worryApi.requestAiAnswer(postId);
      await load();
    } catch {
      showSnackbar("AI 답을 받지 못했어요. 잠시 뒤 다시 눌러 주세요.", "error");
      await load();
    } finally {
      setAiLoading(false);
    }
  };

  const toggleHelpful = async (c: WorryComment) => {
    if (c.is_mine) return;
    // 바로 반영하고, 서버 결과로 맞춘다
    setComments((prev) =>
      prev.map((x) =>
        x.id === c.id
          ? {
              ...x,
              i_found_helpful: !x.i_found_helpful,
              helpful_count: x.helpful_count + (x.i_found_helpful ? -1 : 1),
            }
          : x,
      ),
    );
    try {
      await worryApi.toggleHelpful(c.id);
    } catch {
      load();
    }
  };

  const doDelete = (t: MenuTarget) => {
    Alert.alert(
      t.type === "worry_post" ? "고민 삭제" : "댓글 삭제",
      t.type === "worry_post" ? "이 고민과 달린 댓글이 모두 사라져요." : "이 댓글을 지울까요?",
      [
        { text: "취소", style: "cancel" },
        {
          text: "삭제",
          style: "destructive",
          onPress: async () => {
            try {
              if (t.type === "worry_post") {
                await worryApi.deletePost(t.id);
                navigation.goBack();
              } else {
                await worryApi.deleteComment(t.id);
                load();
              }
            } catch {
              showSnackbar("지우지 못했어요.", "error");
            }
          },
        },
      ],
    );
  };

  const doBlock = (t: MenuTarget) => {
    Alert.alert(
      "이 사용자 차단",
      "이 사용자가 쓴 고민과 댓글이 더 이상 보이지 않아요.",
      [
        { text: "취소", style: "cancel" },
        {
          text: "차단",
          style: "destructive",
          onPress: async () => {
            try {
              await worryApi.blockAuthor(t.type, t.id);
              showSnackbar("차단했어요.", "success");
              if (t.type === "worry_post") navigation.goBack();
              else load();
            } catch {
              showSnackbar("차단하지 못했어요.", "error");
            }
          },
        },
      ],
    );
  };

  const doReport = async (reason: string) => {
    const t = reporting;
    setReporting(null);
    if (!t) return;
    try {
      await worryApi.report(t.type, t.id, reason);
      showSnackbar("신고했어요. 운영자가 확인할게요.", "success");
      load();
    } catch {
      showSnackbar("신고하지 못했어요.", "error");
    }
  };

  const hasAi = comments.some((c) => c.author_kind === "ai");

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <DetailHeader
        onBack={() => navigation.goBack()}
        title="고민"
        serif={false}
        trailingSlot={
          post ? (
            <TouchableOpacity
              onPress={() => setMenu({ type: "worry_post", id: post.id, mine: post.is_mine })}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <Ionicons name="ellipsis-horizontal" size={22} color={COLORS.text} />
            </TouchableOpacity>
          ) : undefined
        }
      />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {loading ? (
          <ActivityIndicator style={{ marginTop: SPACING.xl }} color={COLORS.textSecondary} />
        ) : !post ? (
          <Text style={styles.gone}>지금은 볼 수 없는 고민이에요.</Text>
        ) : (
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.postCard}>
              <Text style={styles.postBody} selectable>
                {post.body}
              </Text>
              {post.photos && post.photos.length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SPACING.sm }}>
                  {post.photos.map((u) => (
                    <TouchableOpacity key={u} onPress={() => setViewing(u)} activeOpacity={0.85}>
                      <Image source={{ uri: u }} style={styles.photo} />
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              ) : null}
              <Text style={styles.meta}>
                {post.is_mine ? "내 고민" : "익명의 수련자"}  {timeAgo(post.created_at)}
              </Text>
              {post.is_hidden ? (
                <Text style={styles.hiddenNote}>신고가 쌓여 다른 사람에게는 숨겨진 글이에요.</Text>
              ) : null}
            </View>

            {post.is_mine && !post.ai_requested && !hasAi && !post.is_hidden ? (
              <Button
                title="AI 상담 선생님께 답 받기"
                variant="secondary"
                onPress={askAi}
                loading={aiLoading}
                prefix={<Ionicons name="sparkles-outline" size={16} color={COLORS.text} />}
              />
            ) : null}
            {aiLoading ? (
              <Text style={styles.meta}>AI가 고민을 읽고 있어요. 잠시만 기다려 주세요.</Text>
            ) : null}

            <Text style={styles.section}>댓글 {comments.length}</Text>
            {comments.length === 0 ? (
              <Text style={styles.meta}>아직 댓글이 없어요. 경험이나 응원을 나눠 주세요.</Text>
            ) : null}
            {comments.map((c) => (
              <View
                key={c.id}
                style={[styles.comment, c.author_kind === "ai" && styles.commentAi]}
              >
                <View style={styles.commentHead}>
                  <Text
                    style={[
                      styles.author,
                      (c.author_kind === "teacher" || c.author_kind === "ai") && styles.authorAccent,
                    ]}
                  >
                    {authorLabel(c)}
                  </Text>
                  {c.author_kind === "teacher" && (c.is_mine || c.is_post_author) ? (
                    <Text style={styles.authorAccent}>요가 선생님</Text>
                  ) : null}
                  <Text style={styles.meta}>{timeAgo(c.created_at)}</Text>
                  <View style={{ flex: 1 }} />
                  <TouchableOpacity
                    onPress={() =>
                      setMenu({
                        type: "worry_comment",
                        id: c.id,
                        mine: c.is_mine,
                        isAi: c.author_kind === "ai",
                      })
                    }
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Ionicons name="ellipsis-horizontal" size={16} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                </View>
                <Text style={styles.commentBody} selectable>
                  {c.body}
                </Text>
                <TouchableOpacity
                  style={styles.helpful}
                  onPress={() => toggleHelpful(c)}
                  disabled={c.is_mine}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name={c.i_found_helpful ? "heart" : "heart-outline"}
                    size={14}
                    color={c.i_found_helpful ? COLORS.accent : COLORS.textSecondary}
                  />
                  <Text style={styles.meta}>
                    도움됐어요{c.helpful_count > 0 ? ` ${c.helpful_count}` : ""}
                  </Text>
                </TouchableOpacity>
              </View>
            ))}
            {hasAi ? (
              <Text style={styles.disclaimer}>
                AI 답은 의료 상담이 아니에요. 통증이나 부상은 선생님, 의료진과 상의해 주세요.
              </Text>
            ) : null}
          </ScrollView>
        )}

        {post && !post.is_hidden ? (
          <View style={styles.inputBar}>
            <TextInput
              style={styles.input}
              placeholder="익명으로 댓글 달기"
              placeholderTextColor={COLORS.textMuted}
              value={draft}
              onChangeText={setDraft}
              multiline
              maxLength={1000}
            />
            <TouchableOpacity
              onPress={send}
              disabled={!draft.trim() || sending}
              style={[styles.sendBtn, (!draft.trim() || sending) && { opacity: 0.4 }]}
            >
              {sending ? (
                <ActivityIndicator size="small" color={COLORS.white} />
              ) : (
                <Ionicons name="arrow-up" size={18} color={COLORS.white} />
              )}
            </TouchableOpacity>
          </View>
        ) : null}
      </KeyboardAvoidingView>

      {/* 글, 댓글 메뉴 */}
      <Sheet visible={!!menu} onClose={() => setMenu(null)}>
        {menu?.mine ? (
          <Button
            title={menu.type === "worry_post" ? "고민 삭제" : "댓글 삭제"}
            variant="destructive"
            onPress={() => {
              const t = menu;
              setMenu(null);
              doDelete(t);
            }}
          />
        ) : (
          <View style={{ gap: SPACING.sm }}>
            <Button
              title="신고하기"
              variant="secondary"
              onPress={() => {
                setReporting(menu);
                setMenu(null);
              }}
            />
            {!menu?.isAi ? (
              <Button
                title="이 사용자 차단"
                variant="destructive"
                onPress={() => {
                  const t = menu;
                  setMenu(null);
                  if (t) doBlock(t);
                }}
              />
            ) : null}
          </View>
        )}
      </Sheet>

      {/* 사진 크게 보기 */}
      <Modal visible={!!viewing} transparent animationType="fade" onRequestClose={() => setViewing(null)}>
        <Pressable style={styles.viewer} onPress={() => setViewing(null)}>
          {viewing ? <Image source={{ uri: viewing }} style={styles.viewerImg} resizeMode="contain" /> : null}
        </Pressable>
      </Modal>

      {/* 신고 사유 */}
      <Sheet visible={!!reporting} onClose={() => setReporting(null)} title="신고 사유">
        <View style={{ gap: SPACING.sm }}>
          {REPORT_REASONS.map((r) => (
            <Button key={r} title={r} variant="outline" onPress={() => doReport(r)} />
          ))}
        </View>
      </Sheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: SPACING.xl },
  gone: { ...TEXT.body, color: COLORS.textSecondary, textAlign: "center", marginTop: SPACING.xl },
  postCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  postBody: { ...TEXT.bodyLg, color: COLORS.text },
  photo: { width: 200, height: 200, borderRadius: RADIUS.md, backgroundColor: COLORS.surfaceDark },
  viewer: { flex: 1, backgroundColor: "rgba(0,0,0,0.92)", justifyContent: "center" },
  viewerImg: { width: "100%", height: "80%" },
  meta: { ...TEXT.caption, color: COLORS.textSecondary },
  hiddenNote: { ...TEXT.caption, color: COLORS.error },
  section: { ...TEXT.captionMed, color: COLORS.text, marginTop: SPACING.sm },
  comment: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: 6,
  },
  commentAi: { borderColor: COLORS.accent },
  commentHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  author: { fontFamily: FONT.sansBold, fontSize: 13, color: COLORS.text },
  authorAccent: { fontFamily: FONT.sansBold, fontSize: 13, color: COLORS.accent },
  commentBody: { ...TEXT.body, color: COLORS.text },
  helpful: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start" },
  disclaimer: { ...TEXT.micro, color: COLORS.textMuted },
  inputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  input: {
    flex: 1,
    ...TEXT.body,
    color: COLORS.text,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.pill,
    paddingHorizontal: SPACING.lg,
    paddingTop: 10,
    paddingBottom: 10,
    maxHeight: 120,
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
