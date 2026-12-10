import { supabase } from "../supabase";

// 수련자 둘러보기와 수련자끼리의 1:1 대화.
// 둘러보기는 스스로 켠 사람끼리만 서로 보인다. 대화는 요청하고 상대가 받아야 열린다.

export type Practitioner = {
  user_id: string;
  name: string;
  avatar_url: string | null;
  bio: string | null;
  card_count: number;
};

export type PractitionerCard = {
  id: string;
  date: string;
  asana: {
    id: string;
    sanskrit_name_kr: string;
    image_number: string | null;
    category_key: string | null;
  };
};

export type DmThreadState = {
  id: string;
  status: "pending" | "accepted";
  requested_by: string;
};

export type PractitionerProfile = {
  user_id: string;
  name: string | null;
  avatar_url: string | null;
  bio: string | null;
  browse_visible: boolean;
  cards: PractitionerCard[];
  thread: DmThreadState | null;
};

export type DmThreadSummary = DmThreadState & {
  peer_id: string;
  peer_name: string | null;
  peer_avatar_url: string | null;
  last_body: string | null;
  last_sender_id: string | null;
  last_at: string;
  unread: boolean;
};

export type DmMessage = {
  id: string;
  thread_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

export const DM_PAGE = 200;

export const dmApi = {
  async getBrowseVisible(userId: string): Promise<boolean> {
    const { data } = await supabase
      .from("user_profiles")
      .select("browse_visible")
      .eq("user_id", userId)
      .maybeSingle();
    return !!(data as { browse_visible?: boolean } | null)?.browse_visible;
  },

  async setBrowseVisible(on: boolean) {
    const { error } = await supabase.rpc("set_browse_visible", { p_on: on });
    if (error) throw error;
  },

  async browse(search: string, offset = 0): Promise<Practitioner[]> {
    const { data, error } = await supabase.rpc("practitioners_browse", {
      p_search: search.trim() || null,
      p_offset: offset,
    });
    if (error) throw error;
    return (data ?? []) as Practitioner[];
  },

  async profile(userId: string): Promise<PractitionerProfile | null> {
    const { data, error } = await supabase.rpc("practitioner_profile", { p_user_id: userId });
    if (error) throw error;
    return (data ?? null) as PractitionerProfile | null;
  },

  /** 그 사람과의 대화를 연다. 없으면 요청 상태로 만든다. */
  async open(userId: string): Promise<string> {
    const { data, error } = await supabase.rpc("dm_open", { p_user_id: userId });
    if (error) throw error;
    return data as string;
  },

  async list(): Promise<DmThreadSummary[]> {
    const { data, error } = await supabase.rpc("dm_list");
    if (error) throw error;
    return (data ?? []) as DmThreadSummary[];
  },

  async unreadCount(): Promise<number> {
    const { data, error } = await supabase.rpc("dm_unread_count");
    if (error) throw error;
    return (data as number) ?? 0;
  },

  async getThread(threadId: string): Promise<(DmThreadState & { user_lo: string; user_hi: string }) | null> {
    const { data, error } = await supabase
      .from("dm_threads")
      .select("id, status, requested_by, user_lo, user_hi")
      .eq("id", threadId)
      .maybeSingle();
    if (error) throw error;
    return data as any;
  },

  async listMessages(threadId: string): Promise<DmMessage[]> {
    const { data, error } = await supabase
      .from("dm_messages")
      .select("*")
      .eq("thread_id", threadId)
      .order("created_at", { ascending: false })
      .limit(DM_PAGE);
    if (error) throw error;
    return ((data ?? []) as DmMessage[]).reverse();
  },

  async send(threadId: string, body: string): Promise<DmMessage> {
    const { data, error } = await supabase.rpc("dm_send", { p_thread_id: threadId, p_body: body });
    if (error) throw error;
    return data as DmMessage;
  },

  async accept(threadId: string) {
    const { error } = await supabase.rpc("dm_accept", { p_thread_id: threadId });
    if (error) throw error;
  },

  /** 대화 나가기(요청 거절 포함). 대화와 메시지가 지워진다. */
  async leave(threadId: string) {
    const { error } = await supabase.rpc("dm_leave", { p_thread_id: threadId });
    if (error) throw error;
  },

  async markRead(threadId: string) {
    await supabase.rpc("dm_mark_read", { p_thread_id: threadId });
  },

  async block(userId: string) {
    const { error } = await supabase.rpc("user_block", { p_user_id: userId });
    if (error) throw error;
  },

  async report(userId: string, reason: string | null) {
    const { error } = await supabase.rpc("user_report", { p_user_id: userId, p_reason: reason });
    if (error) throw error;
  },
};
