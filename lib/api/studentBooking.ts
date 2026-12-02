import { supabase } from "../supabase";

export type StudentStudioMembership = {
  studentProfileId: string;
  teacherId: string;
  studio: {
    id: string;
    name: string;
    location: string | null;
    phone: string | null;
  };
};

export type MyMembershipInfo = {
  id: string;
  type: string;
  class_id: string | null;
  class_title: string | null;
  total_count: number | null;
  used_count: number | null;
  weekly_limit: number | null;
  start_date: string | null;
  end_date: string | null;
};

export const studentBookingApi = {

  async listActiveMemberships(
    studentProfileId: string,
  ): Promise<MyMembershipInfo[]> {
    const { data, error } = await supabase
      .from("memberships")
      .select(
        "id, type, class_id, total_count, used_count, weekly_limit, start_date, end_date, classes(title)",
      )
      .eq("student_id", studentProfileId)
      .eq("status", "active")
      .order("end_date", { ascending: true, nullsFirst: false });
    if (error) throw error;
    return ((data ?? []) as any[]).map((m) => ({
      id: m.id as string,
      type: m.type as string,
      class_id: (m.class_id as string | null) ?? null,
      class_title:
        (Array.isArray(m.classes) ? m.classes[0]?.title : m.classes?.title) ??
        null,
      total_count: (m.total_count as number | null) ?? null,
      used_count: (m.used_count as number | null) ?? null,
      weekly_limit: (m.weekly_limit as number | null) ?? null,
      start_date: (m.start_date as string | null) ?? null,
      end_date: (m.end_date as string | null) ?? null,
    }));
  },

  // All studios the user is registered as a student in (1 per student_profiles row)
  async listMyMemberships(userId: string): Promise<StudentStudioMembership[]> {
    const { data, error } = await supabase
      .from("student_profiles")
      .select(
        "id, teacher_id, studio_id, studio:pivot_studios(id, name, location, phone)",
      )
      .eq("user_id", userId)
      .not("studio_id", "is", null)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return ((data ?? []) as any[])
      .map((row) => {
        const studio = Array.isArray(row.studio) ? row.studio[0] : row.studio;
        if (!studio) return null;
        return {
          studentProfileId: row.id as string,
          teacherId: row.teacher_id as string,
          studio: {
            id: studio.id as string,
            name: studio.name as string,
            location: (studio.location as string | null) ?? null,
            phone: (studio.phone as string | null) ?? null,
          },
        };
      })
      .filter((x): x is StudentStudioMembership => x !== null);
  },
};
