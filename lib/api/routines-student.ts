import { supabase } from "../supabase";
import type { Routine, RoutineItem } from "../../types/teacher";

export type RoutinePreviewItem = {
  order_index: number;
  asanas: {
    id: string;
    sanskrit_name_kr: string;
    image_number: string | null;
  } | null;
};

export type RoutineSummary = Routine & {
  teacher_studio_name: string | null;
  creator_name: string | null;
  item_count: number;
  preview: RoutinePreviewItem[];
  like_count: number;
  liked_by_me: boolean;
  comment_count: number;
};

async function withTeacherStudio(
  routines: any[],
  currentUserId?: string,
): Promise<RoutineSummary[]> {
  if (routines.length === 0) return [];
  const teacherIds = Array.from(new Set(routines.map((r) => r.teacher_id)));
  // 작성자의 요가원 이름(원장/선생님) + 작성자 닉네임(수련생 등 요가원 없는 경우 폴백)
  const [{ data: studios }, { data: profiles }] = await Promise.all([
    supabase.from("pivot_studios").select("owner_id, name").in("owner_id", teacherIds),
    supabase.from("public_profiles").select("user_id, name").in("user_id", teacherIds),
  ]);
  const studioMap = new Map(
    (studios ?? []).map((s) => [s.owner_id, s.name ?? null]),
  );
  const nameMap = new Map(
    (profiles ?? []).map((p) => [p.user_id, p.name ?? null]),
  );
  return routines.map((r: any) => {
    const likes: { user_id: string }[] = r.routine_likes ?? [];
    return {
      ...r,
      teacher_studio_name: studioMap.get(r.teacher_id) ?? null,
      creator_name: nameMap.get(r.teacher_id) ?? null,
      item_count: r.routine_items?.[0]?.count ?? 0,
      preview: (r.preview ?? []) as RoutinePreviewItem[],
      like_count: likes.length,
      liked_by_me: !!currentUserId && likes.some((l) => l.user_id === currentUserId),
      comment_count: r.routine_comments?.[0]?.count ?? 0,
    };
  }) as RoutineSummary[];
}

export const studentRoutinesApi = {
  // 내 소유 루틴 + 공유받은 루틴 (다른 사람의 단순 public 노출은 둘러보기 탭에서)
  async listSharedRoutines(userId?: string): Promise<RoutineSummary[]> {
    let query = supabase
      .from("routines")
      .select(
        "*, routine_items(count), routine_likes(user_id), routine_comments(count), preview:routine_items(order_index, asanas(id, sanskrit_name_kr, image_number))",
      )
      .eq("is_draft", false)
      .order("created_at", { ascending: false });
    if (userId) {
      query = query.or(`visibility.neq.public,teacher_id.eq.${userId}`);
    }
    const { data: routines, error } = await query;
    if (error) throw error;
    return withTeacherStudio(routines ?? [], userId);
  },

  // 전체 공개 시퀀스 — 내가 만든 공개 시퀀스도 포함.
  // currentUserId 는 좋아요(liked_by_me) 표시에만 사용.
  async listPublicRoutines(currentUserId?: string): Promise<RoutineSummary[]> {
    const { data: routines, error } = await supabase
      .from("routines")
      .select(
        "*, routine_items(count), routine_likes(user_id), routine_comments(count), preview:routine_items(order_index, asanas(id, sanskrit_name_kr, image_number))",
      )
      .eq("visibility", "public")
      .eq("is_draft", false)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw error;
    return withTeacherStudio(routines ?? [], currentUserId);
  },

  async toggleRoutineLike(
    routineId: string,
    userId: string,
  ): Promise<{ liked: boolean; like_count: number }> {
    const { data: existing, error: selErr } = await supabase
      .from("routine_likes")
      .select("user_id")
      .eq("routine_id", routineId)
      .eq("user_id", userId)
      .maybeSingle();
    if (selErr) throw selErr;
    if (existing) {
      const { error } = await supabase
        .from("routine_likes")
        .delete()
        .eq("routine_id", routineId)
        .eq("user_id", userId);
      if (error) throw error;
    } else {
      const { error } = await supabase
        .from("routine_likes")
        .insert({ routine_id: routineId, user_id: userId });
      if (error) throw error;
    }
    const { count } = await supabase
      .from("routine_likes")
      .select("user_id", { count: "exact", head: true })
      .eq("routine_id", routineId);
    return { liked: !existing, like_count: count ?? 0 };
  },

  async cloneRoutine(sourceRoutineId: string, newTitle?: string) {
    const { data, error } = await supabase.rpc("clone_routine", {
      p_source_routine_id: sourceRoutineId,
      p_new_title: newTitle ?? undefined,
    });
    if (error) throw error;
    return data as string;
  },

  async getRoutine(routineId: string) {
    const { data: routine, error } = await supabase
      .from("routines")
      .select("*")
      .eq("id", routineId)
      .single();
    if (error) throw error;
    const { data: items, error: iErr } = await supabase
      .from("routine_items")
      .select("*, asanas(*)")
      .eq("routine_id", routineId)
      .order("order_index", { ascending: true });
    if (iErr) throw iErr;
    return {
      routine: routine as Routine,
      items: (items ?? []) as (RoutineItem & {
        asanas: {
          id: string;
          sanskrit_name_kr: string;
          sanskrit_name_en: string;
          image_number: string | null;
          category_name_en: string | null;
        };
      })[],
    };
  },
};
