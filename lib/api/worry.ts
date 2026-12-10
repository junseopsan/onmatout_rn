import { toByteArray } from "base64-js";
import * as FileSystem from "expo-file-system/legacy";
import * as ImagePicker from "expo-image-picker";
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
  photos?: string[];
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
  if (msg.includes("WORRY_TOO_MANY_PHOTOS")) return "사진은 4장까지 올릴 수 있어요.";
  if (msg.includes("WORRY_BAD_PHOTO")) return "사진을 다시 골라 주세요.";
  return "잠시 뒤 다시 시도해 주세요.";
}

// JPEG 의 APP1~APP15 구간(EXIF 위치 정보, 촬영 기기 등)을 빼서 익명 글에서 사진으로 사람을 알 수 없게 한다.
function stripJpegMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes;
  const parts: Uint8Array[] = [bytes.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff) return bytes; // 모르는 구조면 그대로 (올리기 전에 막힘)
    const marker = bytes[i + 1];
    if (marker === 0xda) {
      parts.push(bytes.subarray(i)); // 이미지 데이터부터 끝까지
      break;
    }
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    const end = i + 2 + len;
    if (!(marker >= 0xe1 && marker <= 0xef)) parts.push(bytes.subarray(i, end));
    i = end;
  }
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

const randomName = () =>
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 10)}`;

export const worryApi = {
  // 사진 고르고 올리기. 경로에 사용자 id 를 넣지 않는다 (worry-photos/p/무작위이름).
  async pickAndUploadPhotos(maxCount: number): Promise<{ urls: string[]; message?: string }> {
    if (maxCount <= 0) return { urls: [] };
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return { urls: [], message: "사진 접근 권한이 필요해요." };
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 0.8,
      exif: false,
      allowsMultipleSelection: true,
      selectionLimit: maxCount,
    });
    if (result.canceled || !result.assets?.length) return { urls: [] };
    const urls: string[] = [];
    for (const asset of result.assets.slice(0, maxCount)) {
      const base64 = await FileSystem.readAsStringAsync(asset.uri, { encoding: "base64" } as never);
      let bytes = toByteArray(base64.replace(/\s/g, ""));
      const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
      const isPng = bytes[0] === 0x89 && bytes[1] === 0x50;
      if (!isJpeg && !isPng) return { urls, message: "JPG나 PNG 사진만 올릴 수 있어요." };
      if (isJpeg) bytes = stripJpegMetadata(bytes);
      if (bytes.length > 8 * 1024 * 1024) return { urls, message: "한 장은 8MB 이하로 올려 주세요." };
      const ext = isJpeg ? "jpg" : "png";
      const path = `p/${randomName()}.${ext}`;
      const { error } = await supabase.storage.from("worry-photos").upload(path, bytes, {
        contentType: isJpeg ? "image/jpeg" : "image/png",
        upsert: false,
      });
      if (error) return { urls, message: "사진을 올리지 못했어요." };
      urls.push(supabase.storage.from("worry-photos").getPublicUrl(path).data.publicUrl);
    }
    return { urls };
  },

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

  async createPost(body: string, photos: string[] = []) {
    const { data, error } = await supabase.rpc("worry_create_post", { p_body: body, p_photos: photos });
    if (error) throw error;
    return data as string;
  },

  async updatePost(postId: string, body: string, photos: string[] = []) {
    const { error } = await supabase.rpc("worry_update_post", {
      p_post_id: postId,
      p_body: body,
      p_photos: photos,
    });
    if (error) throw error;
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
