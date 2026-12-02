import { supabase } from "../supabase";

export const nearbyApi = {
  // 본인 위치 갱신
  async updateLocation(lat: number, lng: number): Promise<void> {
    const { error } = await supabase.rpc("update_my_location", {
      p_lat: lat,
      p_lng: lng,
    });
    if (error) throw error;
  },

  // 발견 허용 토글
  async setDiscoverable(on: boolean): Promise<void> {
    const { error } = await supabase.rpc("set_discoverable", { p_on: on });
    if (error) throw error;
  },

  // 내 발견 허용 상태 조회
  async getDiscoverable(userId: string): Promise<boolean> {
    const { data } = await supabase
      .from("user_profiles")
      .select("discoverable")
      .eq("user_id", userId)
      .maybeSingle();
    return !!data?.discoverable;
  },

  // 수련생: 초대 수락 → student_profiles 자동 생성+연결
  async acceptInvite(inviteId: string): Promise<string> {
    const { data, error } = await supabase.rpc("accept_student_invite", {
      p_invite_id: inviteId,
    });
    if (error) throw error;
    return data as string;
  },

  // 수련생: 초대 거절
  async declineInvite(inviteId: string): Promise<void> {
    const { error } = await supabase
      .from("student_invites")
      .update({ status: "declined", decided_at: new Date().toISOString() })
      .eq("id", inviteId);
    if (error) throw error;
  },
};
