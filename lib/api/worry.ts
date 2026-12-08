import { supabase } from "../supabase";

// 요가 고민 상담소 "함께 나누기" (익명 고민 게시판).
// 다른 사람의 user_id 는 서버 함수가 돌려주지 않는다. 신고, 차단도 서버 함수로만 한다.

export type WorryPost = {
  id: string;
  body: string;
  comment_count: number;
  created_at: string;
  is_mine: boolean;
  has_ai?: boolean;
  has_teacher?: boolean;
  is_hidden?: boolean;
  ai_requested?: boolean;
};

export type WorryComment = {
  id: string;
  body: string;
  author_kind: "member" | "teacher" | "ai";
  is_post_author: boolean;
  is_mine: boolean;
  helpful_count: number;
  i_found_helpful: boolean;
  created_at: string;
};

export type WorryTarget = "worry_post" | "worry_comment";

// 서버가 돌려주는 오류 코드를 사용자에게 보일 말로
export function worryErrorMessage(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? "";
  if (msg.includes("WORRY_BAD_WORDS")) return "거친 표현이 있어 올릴 수 없어요. 조금 다듬어 주세요.";
  if (msg.includes("WORRY_TOO_FAST")) return "조금 뒤에 다시 올려 주세요.";
  if (msg.includes("WORRY_NOT_FOUND")) return "지금은 볼 수 없는 글이에요.";
  return "잠시 뒤 다시 시도해 주세요.";
}

export const worryApi = {
  async listPosts(opts: { before?: string | null; mine?: boolean } = {}) {
    const { data, error } = await supabase.rpc("worry_list_posts", {
      p_before: opts.before ?? null,
      p_limit: 20,
      p_mine: opts.mine ?? false,
    });
    if (error) throw error;
    return (data ?? []) as WorryPost[];
  },

  async getPost(postId: string) {
    const { data, error } = await supabase.rpc("worry_get_post", { p_post_id: postId });
    if (error) throw error;
    return ((data ?? []) as WorryPost[])[0] ?? null;
  },

  async listComments(postId: string) {
    const { data, error } = await supabase.rpc("worry_list_comments", { p_post_id: postId });
    if (error) throw error;
    return (data ?? []) as WorryComment[];
  },

  async createPost(body: string) {
    const { data, error } = await supabase.rpc("worry_create_post", { p_body: body });
    if (error) throw error;
    return data as string;
  },

  async createComment(postId: string, body: string) {
    const { data, error } = await supabase.rpc("worry_create_comment", {
      p_post_id: postId,
      p_body: body,
    });
    if (error) throw error;
    return data as string;
  },

  async deletePost(postId: string) {
    const { error } = await supabase.from("worry_posts").delete().eq("id", postId);
    if (error) throw error;
  },

  async deleteComment(commentId: string) {
    const { error } = await supabase.rpc("worry_delete_comment", { p_comment_id: commentId });
    if (error) throw error;
  },

  async toggleHelpful(commentId: string) {
    const { data, error } = await supabase.rpc("worry_toggle_helpful", { p_comment_id: commentId });
    if (error) throw error;
    return !!data;
  },

  async report(target: WorryTarget, id: string, reason: string | null) {
    const { error } = await supabase.rpc("worry_report", {
      p_target_type: target,
      p_target_id: id,
      p_reason: reason,
    });
    if (error) throw error;
  },

  async blockAuthor(target: WorryTarget, id: string) {
    const { error } = await supabase.rpc("worry_block_author", {
      p_target_type: target,
      p_target_id: id,
    });
    if (error) throw error;
  },

  // 글쓴이만, 한 번만. AI 가 첫 댓글을 단다.
  async requestAiAnswer(postId: string) {
    const { error } = await supabase.functions.invoke("yoga-ask", {
      body: { mode: "worry_answer", post_id: postId },
    });
    if (error) throw error;
  },
};
