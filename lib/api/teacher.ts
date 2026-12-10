import { supabase } from "../supabase";
import type {
  Routine,
  RoutineInsert,
  RoutineItem,
  RoutineShare,
  StudentProfile,
  StudentProfileUpdate,
} from "../../types/teacher";

export type TeacherProfile = {
  user_id: string;
  studio_name: string | null;
  bio: string | null;
  location: string | null;
};

export type StudentStatusHistory = {
  id: string;
  status: string;
  custom_status: string | null;
  source: "student" | "membership";
  created_at: string;
};

export type StudentProfileWithSummary = StudentProfile;

export const teacherApi = {
  async listMyStudents(teacherId: string, studioId?: string | null) {
    // 수련생은 가입할 때 원장 이름(teacher_id = 원장)으로 등록된다.
    // 그래서 요가원이 정해져 있으면 요가원 기준으로 불러와야 원장이 아닌 선생님에게도 보인다.
    // 누가 볼 수 있는지는 DB 규칙(is_studio_staff)이 정한다.
    let q = supabase
      .from("student_profiles")
      .select("*")
      // 내보낸(archived) 수련생은 명단에서 제외 — 데이터는 보존되지만 목록엔 안 보임.
      .neq("status", "archived");
    q = studioId ? q.eq("studio_id", studioId) : q.eq("teacher_id", teacherId);
    const { data, error } = await q.order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as StudentProfileWithSummary[];
  },

  async getStudent(studentProfileId: string) {
    const { data, error } = await supabase
      .from("student_profiles")
      .select("*")
      .eq("id", studentProfileId)
      .single();
    if (error) throw error;
    return data as StudentProfile;
  },

  // 요가원에서 수련생 내보내기.
  //  - 가입한 회원(user_id 있음): 보관(archived) + 연결 해제. 출석/수련권/기록 보존,
  //    같은 전화번호로 재가입 시 복원.
  //  - 미가입(직접 추가) 프로필(user_id 없음): 완전 삭제. 계정이 없어 보관 의미가 없고,
  //    보관해두면 전화번호 매칭으로 되살아나는 부작용만 생긴다.
  async removeStudentFromStudio(studentProfileId: string) {
    const { data: prof } = await supabase
      .from("student_profiles")
      .select("user_id, invite_code_used_at")
      .eq("id", studentProfileId)
      .maybeSingle();

    // 가입한 적이 전혀 없는 순수 직접추가 프로필만 완전 삭제.
    // (가입 이력이 있으면 — 현재 가입중이거나 과거 가입 후 내보내진 회원이면 — 보관 유지)
    if (prof && prof.user_id == null && prof.invite_code_used_at == null) {
      const { error } = await supabase
        .from("student_profiles")
        .delete()
        .eq("id", studentProfileId);
      if (error) throw error;
      return;
    }

    const { error } = await supabase
      .from("student_profiles")
      .update({
        status: "archived",
        user_id: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", studentProfileId);
    if (error) throw error;
  },

  // 학생 상태(수련 중/휴식/커스텀/내보냄) 변경 이력
  async listStudentStatusHistory(studentProfileId: string) {
    const { data, error } = await supabase
      .from("student_status_history")
      .select("id, status, custom_status, source, created_at")
      .eq("student_profile_id", studentProfileId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as StudentStatusHistory[];
  },

  async listMyRoutines(teacherId: string) {
    const [{ data, error }, { data: profile }] = await Promise.all([
      supabase
        .from("routines")
        .select(
          "*, routine_items(count), routine_likes(user_id), routine_comments(count), preview:routine_items(order_index, asanas(id, sanskrit_name_kr, image_number))",
        )
        .eq("teacher_id", teacherId)
        .order("created_at", { ascending: false }),
      supabase
        .from("pivot_studios")
        .select("name")
        .eq("owner_id", teacherId)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle(),
    ]);
    if (error) throw error;
    const studioName = profile?.name ?? null;
    // 카드에는 올린 사람의 닉네임을 보인다
    const { data: me } = await supabase
      .from("public_profiles")
      .select("name")
      .eq("user_id", teacherId)
      .maybeSingle();
    const creatorName = me?.name ?? null;
    return (data ?? []).map((r: any) => {
      const likes: { user_id: string }[] = r.routine_likes ?? [];
      return {
        ...r,
        teacher_studio_name: studioName,
        creator_name: creatorName,
        like_count: likes.length,
        liked_by_me: likes.some((l) => l.user_id === teacherId),
        comment_count: r.routine_comments?.[0]?.count ?? 0,
      };
    }) as (Routine & {
      routine_items: { count: number }[];
      preview: {
        order_index: number;
        asanas: {
          id: string;
          sanskrit_name_kr: string;
          image_number: string | null;
        } | null;
      }[];
      teacher_studio_name: string | null;
      like_count: number;
      liked_by_me: boolean;
      comment_count: number;
      is_draft: boolean;
      visibility: string;
    })[];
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

  async getRoutine(routineId: string) {
    const { data: routine, error: rErr } = await supabase
      .from("routines")
      .select("*")
      .eq("id", routineId)
      .single();
    if (rErr) throw rErr;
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
          category_key: string | null;
        };
      })[],
    };
  },

  async createRoutine(
    input: RoutineInsert & { is_draft?: boolean },
    items: { asana_id: string; duration_seconds?: number | null; memo?: string | null }[],
  ) {
    const { data: created, error } = await supabase
      .from("routines")
      .insert(input as any)
      .select()
      .single();
    if (error) throw error;
    const routine = created as Routine;
    if (items.length > 0) {
      const rows = items.map((it, idx) => ({
        routine_id: routine.id,
        asana_id: it.asana_id,
        order_index: idx,
        duration_seconds: it.duration_seconds ?? null,
        memo: it.memo ?? null,
      }));
      const { error: itemErr } = await supabase.from("routine_items").insert(rows);
      if (itemErr) throw itemErr;
    }
    return routine;
  },

  async shareRoutine(input: {
    routineId: string;
    teacherId: string;
    classId?: string | null;
    studentId?: string | null;
  }) {
    const { error } = await supabase.from("routine_shares").insert({
      routine_id: input.routineId,
      teacher_id: input.teacherId,
      class_id: input.classId ?? null,
      student_id: input.studentId ?? null,
    });
    if (error) throw error;
  },

  async setRoutineVisibility(routineId: string, visibility: "private" | "public") {
    const { error } = await supabase
      .from("routines")
      .update({ visibility })
      .eq("id", routineId);
    if (error) throw error;
  },

  async updateRoutine(
    routineId: string,
    patch: {
      title?: string;
      description?: string | null;
      visibility?: "private" | "public";
      is_draft?: boolean;
    },
  ) {
    const { error } = await supabase
      .from("routines")
      .update({ ...patch, updated_at: new Date().toISOString() } as any)
      .eq("id", routineId);
    if (error) throw error;
  },

  async replaceRoutineItems(
    routineId: string,
    items: {
      asana_id: string;
      duration_seconds?: number | null;
      memo?: string | null;
    }[],
  ) {
    const { error: delErr } = await supabase
      .from("routine_items")
      .delete()
      .eq("routine_id", routineId);
    if (delErr) throw delErr;
    if (items.length === 0) return;
    const rows = items.map((it, idx) => ({
      routine_id: routineId,
      asana_id: it.asana_id,
      order_index: idx,
      duration_seconds: it.duration_seconds ?? null,
      memo: it.memo ?? null,
    }));
    const { error } = await supabase.from("routine_items").insert(rows);
    if (error) throw error;
  },

  async cloneRoutine(sourceRoutineId: string, newTitle?: string) {
    const { data, error } = await supabase.rpc("clone_routine", {
      p_source_routine_id: sourceRoutineId,
      p_new_title: newTitle ?? undefined,
    });
    if (error) throw error;
    return data as string;
  },

  async deleteRoutine(routineId: string) {
    // 의존 행 정리 후 본체 삭제 (FK cascade 미설정 대비)
    await supabase.from("routine_shares").delete().eq("routine_id", routineId);
    await supabase.from("routine_items").delete().eq("routine_id", routineId);
    const { error } = await supabase
      .from("routines")
      .delete()
      .eq("id", routineId);
    if (error) throw error;
  },

  async getMyTeacherProfile(userId: string) {
    const { data, error } = await supabase
      .from("teacher_profiles")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    return data as TeacherProfile | null;
  },

  async updateStudent(studentProfileId: string, input: StudentProfileUpdate) {
    const { data, error } = await supabase
      .from("student_profiles")
      .update(input)
      .eq("id", studentProfileId)
      .select()
      .single();
    if (error) throw error;
    return data as StudentProfile;
  },

  async listRoutineShares(routineId: string) {
    const { data, error } = await supabase
      .from("routine_shares")
      .select("*, classes(title), student_profiles(name)")
      .eq("routine_id", routineId)
      .order("shared_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as (RoutineShare & {
      classes: { title: string } | null;
      student_profiles: { name: string } | null;
    })[];
  },
};
