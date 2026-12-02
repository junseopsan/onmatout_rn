import { supabase } from "../supabase";
import { kstToday } from "../utils/date";

// 요가원 단위 출석 (수업 없음). DB 함수: teacher_check_in, teacher_undo_check_in,
// issue_checkin_token, student_check_in (supabase/migrations/20261201000000_studio_checkin_attendance.sql)

export type CheckInResult = {
  status: "ok" | "already" | "expired" | "not_member";
  attendance_id?: string;
  deducted?: boolean;
  membership_type?: "count" | "period_weekly" | "period_unlimited" | null;
  membership_name?: string | null;
  total?: number | null;
  remaining?: number | null;
  end_date?: string | null;
  studio_name?: string | null;
};

export type StudioAttendanceRow = {
  id: string;
  student_id: string;
  attendance_date: string;
  source: "teacher_manual" | "student_qr" | "student_cancel" | "system_auto";
  deducted: boolean;
  status: string;
  created_at: string;
};

// QR 내용: 앱 안 스캐너가 이 접두어를 보고 출석 토큰으로 인식한다
export const CHECKIN_QR_PREFIX = "onmatout-checkin:";
export function parseCheckinQr(data: string): string | null {
  const s = data.trim();
  if (s.startsWith(CHECKIN_QR_PREFIX)) return s.slice(CHECKIN_QR_PREFIX.length) || null;
  const m = s.match(/onmatout\.com\/c\/([0-9a-f]{20,})/i);
  return m ? m[1] : null;
}

// 한국 날짜 (YYYY-MM-DD) — 공용 유틸을 그대로 내보낸다
export { kstToday };

export const checkinApi = {
  async teacherCheckIn(studentId: string, date?: string): Promise<CheckInResult> {
    const { data, error } = await supabase.rpc("teacher_check_in", {
      p_student_id: studentId,
      p_date: date ?? null,
    });
    if (error) throw error;
    return data as CheckInResult;
  },

  async teacherUndoCheckIn(studentId: string, date?: string): Promise<{ status: "undone" | "none" }> {
    const { data, error } = await supabase.rpc("teacher_undo_check_in", {
      p_student_id: studentId,
      p_date: date ?? null,
    });
    if (error) throw error;
    return data as { status: "undone" | "none" };
  },

  async issueToken(studioId: string): Promise<{ token: string; expires_at: string }> {
    const { data, error } = await supabase.rpc("issue_checkin_token", { p_studio_id: studioId });
    if (error) throw error;
    return data as { token: string; expires_at: string };
  },

  async studentCheckIn(token: string): Promise<CheckInResult> {
    const { data, error } = await supabase.rpc("student_check_in", { p_token: token });
    if (error) throw error;
    return data as CheckInResult;
  },

  // 요가원의 특정 날짜 출석 (수업 없는 출석만)
  async listStudioAttendance(studioId: string, date: string): Promise<StudioAttendanceRow[]> {
    const { data, error } = await supabase
      .from("attendance")
      .select("id, student_id, attendance_date, source, deducted, status, created_at")
      .eq("studio_id", studioId)
      .eq("attendance_date", date)
      .is("class_id", null)
      .order("created_at", { ascending: true });
    if (error) throw error;
    return (data ?? []) as StudioAttendanceRow[];
  },

  // 이번 달(한국 날짜) 출석 수 — 선생님이 요가톡에서 참고로 보는 요약용
  async countThisMonth(studentProfileId: string): Promise<number> {
    const monthStart = `${kstToday().slice(0, 7)}-01`;
    const { count, error } = await supabase
      .from("attendance")
      .select("id", { count: "exact", head: true })
      .eq("student_id", studentProfileId)
      .gte("attendance_date", monthStart)
      .in("status", ["present", "late", "makeup"]);
    if (error) throw error;
    return count ?? 0;
  },

  // 수련생 본인의 출석 기록 (요가원 기준, 예전 수업 출석 포함)
  async listMyAttendance(studentProfileId: string, limit = 30): Promise<StudioAttendanceRow[]> {
    const { data, error } = await supabase
      .from("attendance")
      .select("id, student_id, attendance_date, source, deducted, status, created_at")
      .eq("student_id", studentProfileId)
      .in("status", ["present", "late", "makeup"])
      .order("attendance_date", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []) as StudioAttendanceRow[];
  },
};
