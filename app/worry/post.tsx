import { Ionicons } from "@expo/vector-icons";
import { RouteProp, useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useState } from "react";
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
import { OmIcon } from "../../components/ui/OmIcon";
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

  // 글을 고치고 돌아왔을 때도 새로 불러온다
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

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
            {/* 고민 본문: 상자 없이 글쓴이 줄, 본문, 사진 */}
            <View style={styles.post}>
              <View style={styles.byline}>
                <View style={styles.avatar}>
                  <Ionicons name="person" size={15} color={COLORS.textSecondary} />
                </View>
                <View>
                  <Text style={styles.author}>{post.is_mine ? "내 고민" : "익명의 수련자"}</Text>
                  <Text style={styles.time}>{timeAgo(post.created_at)}</Text>
                </View>
              </View>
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
              {post.is_hidden ? (
                <Text style={styles.hiddenNote}>신고가 쌓여 다른 사람에게는 숨겨진 글이에요.</Text>
              ) : null}
            </View>

            {/* 글쓴이만, 한 번만: AI 가 첫 댓글을 단다 */}
            {post.is_mine && !post.ai_requested && !hasAi && !post.is_hidden ? (
              <TouchableOpacity
                style={styles.aiAsk}
                onPress={askAi}
                disabled={aiLoading}
                activeOpacity={0.8}
              >
                <View style={styles.aiAvatar}>
                  <OmIcon size={18} color={COLORS.white} />
                </View>
                <View style={styles.aiAskMain}>
                  <Text style={styles.aiAskTitle}>
                    {aiLoading ? "AI가 고민을 읽고 있어요" : "AI에게 먼저 답 받아 보기"}
                  </Text>
                  <Text style={styles.time}>
                    {aiLoading ? "잠시만 기다려 주세요." : "AI가 첫 댓글을 달아요. 한 번만 받을 수 있어요."}
                  </Text>
                </View>
                {aiLoading ? (
                  <ActivityIndicator size="small" color={COLORS.textSecondary} />
                ) : (
                  <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
                )}
              </TouchableOpacity>
            ) : null}

            <View style={styles.sectionRow}>
              <Text style={styles.section}>댓글</Text>
              <Text style={styles.sectionCount}>{comments.length}</Text>
            </View>
            {comments.length === 0 ? (
              <View style={styles.empty}>
                <Ionicons name="chatbubble-ellipses-outline" size={26} color={COLORS.textMuted} />
                <Text style={styles.emptyTitle}>아직 댓글이 없어요</Text>
                <Text style={styles.emptyText}>비슷한 경험이나 응원 한마디를 남겨 주세요.</Text>
              </View>
            ) : null}
            {comments.map((c, i) => {
              const isAi = c.author_kind === "ai";
              const isTeacher = c.author_kind === "teacher";
              return (
                <View
                  key={c.id}
                  style={[styles.comment, i > 0 && !isAi && styles.commentLine, isAi && styles.commentAi]}
                >
                  <View style={styles.commentHead}>
                    {isAi ? (
                      <View style={[styles.avatar, styles.avatarAi]}>
                        <OmIcon size={15} color={COLORS.white} />
                      </View>
                    ) : (
                      <View style={styles.avatar}>
                        <Ionicons
                          name={isTeacher ? "school" : "person"}
                          size={14}
                          color={isTeacher ? COLORS.accent : COLORS.textSecondary}
                        />
                      </View>
                    )}
                    <Text style={[styles.author, (isTeacher || isAi) && styles.authorAccent]}>
                      {authorLabel(c)}
                    </Text>
                    {isTeacher && (c.is_mine || c.is_post_author) ? (
                      <Text style={styles.tag}>요가 선생님</Text>
                    ) : null}
                    <Text style={styles.time}>{timeAgo(c.created_at)}</Text>
                    <View style={{ flex: 1 }} />
                    <TouchableOpacity
                      onPress={() =>
                        setMenu({ type: "worry_comment", id: c.id, mine: c.is_mine, isAi })
                      }
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                      <Ionicons name="ellipsis-horizontal" size={16} color={COLORS.textMuted} />
                    </TouchableOpacity>
                  </View>
                  <View style={styles.commentMain}>
                    <Text style={styles.commentBody} selectable>
                      {c.body}
                    </Text>
                    <TouchableOpacity
                      style={[styles.helpful, c.i_found_helpful && styles.helpfulOn]}
                      onPress={() => toggleHelpful(c)}
                      disabled={c.is_mine}
                      activeOpacity={0.7}
                    >
                      <Ionicons
                        name={c.i_found_helpful ? "heart" : "heart-outline"}
                        size={13}
                        color={c.i_found_helpful ? COLORS.primary : COLORS.textSecondary}
                      />
                      <Text style={[styles.helpfulText, c.i_found_helpful && { color: COLORS.text }]}>
                        도움됐어요{c.helpful_count > 0 ? ` ${c.helpful_count}` : ""}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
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
          <View style={{ gap: SPACING.sm }}>
          {menu.type === "worry_post" && !post?.is_hidden ? (
            <Button
              title="고민 고치기"
              variant="secondary"
              onPress={() => {
                const t = menu;
                setMenu(null);
                navigation.navigate("WorryWrite", { postId: t.id });
              }}
            />
          ) : null}
          <Button
            title={menu.type === "worry_post" ? "고민 삭제" : "댓글 삭제"}
            variant="destructive"
            onPress={() => {
              const t = menu;
              setMenu(null);
              doDelete(t);
            }}
          />
          </View>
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
  content: { padding: SPACING.lg, paddingBottom: SPACING.xl, flexGrow: 1 },
  gone: { ...TEXT.body, color: COLORS.textSecondary, textAlign: "center", marginTop: SPACING.xl },
  post: {
    gap: SPACING.md,
    paddingBottom: SPACING.lg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  byline: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarAi: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  postBody: { ...TEXT.bodyLg, color: COLORS.text },
  photo: { width: 200, height: 200, borderRadius: RADIUS.md, backgroundColor: COLORS.surfaceDark },
  viewer: { flex: 1, backgroundColor: "rgba(0,0,0,0.92)", justifyContent: "center" },
  viewerImg: { width: "100%", height: "80%" },
  time: { ...TEXT.caption, color: COLORS.textMuted },
  hiddenNote: { ...TEXT.caption, color: COLORS.error },
  aiAsk: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: SPACING.lg,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 12,
    paddingHorizontal: SPACING.md,
  },
  aiAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  aiAskMain: { flex: 1, gap: 2 },
  aiAskTitle: { fontFamily: FONT.sansSemiBold, fontSize: 14, color: COLORS.text },
  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: SPACING.xl,
    marginBottom: SPACING.xs,
  },
  section: { fontFamily: FONT.sansBold, fontSize: 14, color: COLORS.text },
  sectionCount: { fontFamily: FONT.sansBold, fontSize: 14, color: COLORS.textMuted },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: SPACING.xxl },
  emptyTitle: { fontFamily: FONT.sansSemiBold, fontSize: 14, color: COLORS.textSecondary, marginTop: 4 },
  emptyText: { ...TEXT.caption, color: COLORS.textMuted, textAlign: "center" },
  comment: { paddingVertical: SPACING.md, gap: 6 },
  commentLine: { borderTopWidth: 1, borderTopColor: COLORS.border },
  commentAi: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    marginVertical: SPACING.sm,
  },
  commentHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  commentMain: { paddingLeft: 36, gap: 8 },
  author: { fontFamily: FONT.sansBold, fontSize: 13, color: COLORS.text },
  authorAccent: { color: COLORS.accent },
  tag: { fontFamily: FONT.sansBold, fontSize: 11, color: COLORS.accent },
  commentBody: { ...TEXT.body, color: COLORS.text },
  helpful: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  helpfulOn: { backgroundColor: COLORS.surface },
  helpfulText: { ...TEXT.caption, color: COLORS.textSecondary },
  disclaimer: { ...TEXT.micro, color: COLORS.textMuted, marginTop: SPACING.md },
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
