import { supabase } from "../supabase";

// 요가원 초대: 가입한 사용자를 닉네임으로 검색하거나 근처에서 찾아 초대한다.
// 초대받은 사람이 알림에서 수락해야 수련생으로 연결된다.

export type InviteCandidate = {
  user_id: string;
  nickname: string | null;
  avatar_url: string | null;
  /** 근처 찾기 결과에만 있다 */
  distance_m?: number;
  is_member: boolean;
  invited: boolean;
};

export type InviteResult = "invited" | "pending" | "already_member" | "declined_recently";

export const invitesApi = {
  // 근처에서 나를 보이게 할지 (끄면 저장된 위치도 지운다)
  async setDiscoverable(on: boolean): Promise<void> {
    const { error } = await supabase.rpc("set_discoverable", { p_on: on });
    if (error) throw error;
  },

  async getDiscoverable(userId: string): Promise<boolean> {
    const { data } = await supabase
      .from("user_profiles")
      .select("discoverable")
      .eq("user_id", userId)
      .maybeSingle();
    return !!(data as { discoverable?: boolean } | null)?.discoverable;
  },

  async updateLocation(lat: number, lng: number): Promise<void> {
    const { error } = await supabase.rpc("update_my_location", { p_lat: lat, p_lng: lng });
    if (error) throw error;
  },

  // 선생님: 근처에서 보이기를 켠 가입자
  async findNearby(studioId: string, lat: number, lng: number, radiusM = 300): Promise<InviteCandidate[]> {
    const { data, error } = await supabase.rpc("find_nearby_users", {
      p_studio_id: studioId,
      p_lat: lat,
      p_lng: lng,
      p_radius_m: radiusM,
    });
    if (error) throw error;
    return (data ?? []) as InviteCandidate[];
  },

  // 선생님: 닉네임으로 가입자 검색 (두 글자 이상)
  async search(studioId: string, query: string): Promise<InviteCandidate[]> {
    const { data, error } = await supabase.rpc("search_users_to_invite", {
      p_studio_id: studioId,
      p_query: query,
    });
    if (error) throw error;
    return (data ?? []) as InviteCandidate[];
  },

  async invite(studioId: string, userId: string): Promise<InviteResult> {
    const { data, error } = await supabase.rpc("invite_user_to_studio", {
      p_studio_id: studioId,
      p_user_id: userId,
    });
    if (error) throw error;
    return ((data as { status?: InviteResult } | null)?.status ?? "invited") as InviteResult;
  },

  // 초대받은 사람: 수락하면 그 요가원의 수련생으로 연결된다
  async accept(inviteId: string): Promise<void> {
    const { error } = await supabase.rpc("accept_student_invite", { p_invite_id: inviteId });
    if (error) throw error;
  },

  async decline(inviteId: string): Promise<void> {
    const { error } = await supabase.rpc("decline_student_invite", { p_invite_id: inviteId });
    if (error) throw error;
  },
};
