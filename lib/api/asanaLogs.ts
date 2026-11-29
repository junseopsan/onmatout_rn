import { supabase } from "../supabase";

// 아사나별 내 수련 기록 (asana_practice_logs). RLS 로 본인 행만 보인다.
export type AsanaPracticeLog = {
  id: string;
  user_id: string;
  asana_id: string;
  practiced_on: string; // YYYY-MM-DD
  hold_seconds: number | null;
  feeling: number | null; // 1~5
  note: string | null;
  photo_url: string | null;
  created_at: string;
  updated_at: string;
};

export type AsanaPracticeLogInput = {
  practiced_on?: string;
  hold_seconds?: number | null;
  feeling?: number | null;
  note?: string | null;
};

// 생성 타입(database.types.ts)이 오래돼 새 테이블이 없으므로 테이블명은 any 로 우회한다.
const table = () => supabase.from("asana_practice_logs" as any);

export const asanaLogsApi = {
  async listForAsana(userId: string, asanaId: string, limit = 50) {
    const { data, error } = await table()
      .select("*")
      .eq("user_id", userId)
      .eq("asana_id", asanaId)
      .order("practiced_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []) as unknown as AsanaPracticeLog[];
  },

  async create(userId: string, asanaId: string, input: AsanaPracticeLogInput) {
    const { data, error } = await table()
      .insert({ user_id: userId, asana_id: asanaId, ...input } as any)
      .select()
      .single();
    if (error) throw error;
    return data as unknown as AsanaPracticeLog;
  },

  async update(id: string, input: AsanaPracticeLogInput) {
    const { data, error } = await table()
      .update(input as any)
      .eq("id", id)
      .select()
      .single();
    if (error) throw error;
    return data as unknown as AsanaPracticeLog;
  },

  async remove(id: string) {
    const { error } = await table().delete().eq("id", id);
    if (error) throw error;
  },

  // 이 아사나가 포함된 일반 수련 기록(practice_records) 수.
  // asanas 는 아사나 id 문자열 배열(jsonb) — jsonb 포함 검사는 JSON 문자열로 넘긴다.
  async countRecordsWithAsana(userId: string, asanaId: string) {
    const { count, error } = await supabase
      .from("practice_records")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .filter("asanas", "cs", JSON.stringify([asanaId]));
    if (error) throw error;
    return count ?? 0;
  },
};
