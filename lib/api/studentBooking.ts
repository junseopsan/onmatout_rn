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

export type StudioFullInfo = {
  id: string;
  name: string;
  location: string | null;
  map_url: string | null;
  phone: string | null;
  hours_text: string | null;
  website_url: string | null;
  instagram_url: string | null;
  kakao_url: string | null;
  description: string | null;
  policy_text: string | null;
  pricing_text: string | null;
  pricing_image_url: string | null;
  policy_image_url: string | null;
  description_image_url: string | null;
  rules_image_url: string | null;
  photos: string[];
  hours_by_day: Record<string, string> | null;
  bank_account: string | null;
  qna_enabled: boolean;
  ownerName: string | null;
};

export const studentBookingApi = {
  async getStudioFullInfo(studioId: string): Promise<StudioFullInfo | null> {
    const { data: studio, error } = await supabase
      .from("pivot_studios")
      .select(
        "id, name, location, map_url, phone, hours_text, website_url, instagram_url, kakao_url, description, policy_text, pricing_text, pricing_image_url, policy_image_url, description_image_url, rules_image_url, photos, hours_by_day, bank_account, qna_enabled, owner_id",
      )
      .eq("id", studioId)
      .maybeSingle();
    if (error) throw error;
    if (!studio) return null;
    let ownerName: string | null = null;
    if (studio.owner_id) {
      const { data: ownerProfile } = await supabase
        .from("public_profiles")
        .select("name")
        .eq("user_id", studio.owner_id)
        .maybeSingle();
      ownerName = (ownerProfile?.name as string | null) ?? null;
    }
    return {
      id: studio.id as string,
      name: studio.name as string,
      location: (studio.location as string | null) ?? null,
      map_url: (studio.map_url as string | null) ?? null,
      phone: (studio.phone as string | null) ?? null,
      hours_text: (studio.hours_text as string | null) ?? null,
      website_url: (studio.website_url as string | null) ?? null,
      instagram_url: (studio.instagram_url as string | null) ?? null,
      kakao_url: (studio.kakao_url as string | null) ?? null,
      description: (studio.description as string | null) ?? null,
      policy_text: (studio.policy_text as string | null) ?? null,
      pricing_text: (studio.pricing_text as string | null) ?? null,
      pricing_image_url: (studio.pricing_image_url as string | null) ?? null,
      policy_image_url: (studio.policy_image_url as string | null) ?? null,
      description_image_url:
        (studio.description_image_url as string | null) ?? null,
      rules_image_url: (studio.rules_image_url as string | null) ?? null,
      photos: (studio.photos as string[] | null) ?? [],
      hours_by_day:
        (studio.hours_by_day as Record<string, string> | null) ?? null,
      bank_account: (studio.bank_account as string | null) ?? null,
      qna_enabled: (studio.qna_enabled as boolean | null) ?? false,
      ownerName,
    };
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
