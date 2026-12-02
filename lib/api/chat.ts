import { supabase } from "../supabase";

export type ChatRoom = {
  id: string;
  studio_id: string;
  scope: "studio" | "group";
  title: string | null;
  image_url: string | null;
  created_by: string;
  created_at: string;
  last_activity_at: string;
  // 사용자별 설정 (chat_room_members)
  muted: boolean;
  favorite: boolean;
  pinned: boolean;
};

export type ChatMessage = {
  id: string;
  room_id: string;
  sender_id: string;
  sender_role: "teacher" | "student";
  body: string;
  created_at: string;
  updated_at: string | null;
};

// 방별 최신 메시지 + 안읽음 여부 (목록 미리보기/정렬용)
export type RoomDigest = {
  body: string;
  created_at: string;
  sender_id: string;
  unread: boolean;
};

export const chatApi = {
  // 내가 속한 방 목록 (RLS가 멤버 방만 반환). studio 방 + 내 그룹방.
  // 사용자별 설정(muted/favorite/pinned)을 합치고, 고정·즐겨찾기·최근활동 순 정렬.
  async listRooms(studioId: string): Promise<ChatRoom[]> {
    const { data, error } = await supabase
      .from("chat_rooms")
      .select("*")
      .eq("studio_id", studioId);
    if (error) throw error;
    const rooms = (data ?? []) as any[];
    if (rooms.length === 0) return [];

    const uid = (await supabase.auth.getUser()).data.user?.id ?? null;
    const prefs = new Map<
      string,
      { muted: boolean; favorite: boolean; pinned: boolean }
    >();
    if (uid) {
      const { data: mems } = await supabase
        .from("chat_room_members")
        .select("room_id, muted, favorite, pinned")
        .eq("user_id", uid)
        .in(
          "room_id",
          rooms.map((r) => r.id),
        );
      for (const m of mems ?? []) {
        prefs.set(m.room_id, {
          muted: !!m.muted,
          favorite: !!m.favorite,
          pinned: !!m.pinned,
        });
      }
    }

    return rooms
      .map((r) => ({
        ...r,
        muted: prefs.get(r.id)?.muted ?? false,
        favorite: prefs.get(r.id)?.favorite ?? false,
        pinned: prefs.get(r.id)?.pinned ?? false,
      }))
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
        return a.last_activity_at < b.last_activity_at ? 1 : -1;
      }) as ChatRoom[];
  },

  // 사용자별 방 설정 변경 (pref 컬럼만 안전하게 — SECURITY DEFINER RPC)
  async setRoomPrefs(
    roomId: string,
    prefs: { muted?: boolean; favorite?: boolean; pinned?: boolean },
  ): Promise<void> {
    const { error } = await supabase.rpc("set_room_member_prefs", {
      p_room_id: roomId,
      p_muted: prefs.muted ?? null,
      p_favorite: prefs.favorite ?? null,
      p_pinned: prefs.pinned ?? null,
    });
    if (error) throw error;
  },

  // 방 나가기 (그룹방만 — 호출부에서 제한). 본인 멤버 행 삭제.
  async leaveRoom(roomId: string): Promise<void> {
    const uid = (await supabase.auth.getUser()).data.user?.id;
    if (!uid) throw new Error("로그인이 필요해요.");
    const { error } = await supabase
      .from("chat_room_members")
      .delete()
      .eq("room_id", roomId)
      .eq("user_id", uid);
    if (error) throw error;
  },

  async getOrCreateStudioRoom(studioId: string): Promise<string> {
    const { data, error } = await supabase.rpc("get_or_create_studio_room", {
      p_studio_id: studioId,
    });
    if (error) throw error;
    return data as string;
  },

  async createGroupRoom(input: {
    studioId: string;
    title: string;
    memberUserIds: string[];
    imageUrl?: string | null;
  }): Promise<string> {
    const { data, error } = await supabase.rpc("create_group_room", {
      p_studio_id: input.studioId,
      p_title: input.title,
      p_member_user_ids: input.memberUserIds,
      p_image_url: input.imageUrl ?? null,
    });
    if (error) throw error;
    return data as string;
  },

  // 그룹방 정보 수정 (방장만)
  async updateGroupRoom(input: {
    roomId: string;
    title: string;
    imageUrl?: string | null;
  }): Promise<void> {
    const { error } = await supabase.rpc("update_group_room", {
      p_room_id: input.roomId,
      p_title: input.title,
      p_image_url: input.imageUrl ?? null,
    });
    if (error) throw error;
  },

  async listRoomMembers(
    roomId: string,
  ): Promise<{ user_id: string; role: string; name: string | null }[]> {
    const { data, error } = await supabase.rpc("list_room_members", {
      p_room_id: roomId,
    });
    if (error) throw error;
    return (data ?? []) as {
      user_id: string;
      role: string;
      name: string | null;
    }[];
  },

  async addGroupMember(roomId: string, userId: string): Promise<void> {
    const { error } = await supabase.rpc("add_group_member", {
      p_room_id: roomId,
      p_user_id: userId,
    });
    if (error) throw error;
  },

  async removeGroupMember(roomId: string, userId: string): Promise<void> {
    const { error } = await supabase.rpc("remove_group_member", {
      p_room_id: roomId,
      p_user_id: userId,
    });
    if (error) throw error;
  },

  async getRoom(roomId: string): Promise<ChatRoom | null> {
    const { data, error } = await supabase
      .from("chat_rooms")
      .select("*")
      .eq("id", roomId)
      .maybeSingle();
    if (error) throw error;
    return (data as ChatRoom) ?? null;
  },

  async listMessages(roomId: string): Promise<ChatMessage[]> {
    const { data, error } = await supabase
      .from("chat_messages")
      .select("*")
      .eq("room_id", roomId)
      .order("created_at", { ascending: true });
    if (error) throw error;
    return (data ?? []) as ChatMessage[];
  },

  async sendMessage(input: {
    roomId: string;
    senderId: string;
    role: "teacher" | "student";
    body: string;
  }): Promise<ChatMessage> {
    const { data, error } = await supabase
      .from("chat_messages")
      .insert({
        room_id: input.roomId,
        sender_id: input.senderId,
        sender_role: input.role,
        body: input.body,
      })
      .select()
      .single();
    if (error) throw error;
    return data as ChatMessage;
  },

  // 본인 메시지 수정 (RLS: sender_id = auth.uid())
  async editMessage(messageId: string, body: string) {
    const { error } = await supabase
      .from("chat_messages")
      .update({ body, updated_at: new Date().toISOString() })
      .eq("id", messageId);
    if (error) throw error;
  },

  // 본인 메시지 삭제 (완전 삭제)
  async deleteMessage(messageId: string) {
    const { error } = await supabase
      .from("chat_messages")
      .delete()
      .eq("id", messageId);
    if (error) throw error;
  },

  async senderProfiles(
    userIds: string[],
  ): Promise<Map<string, { name: string; avatarUrl: string | null }>> {
    const ids = Array.from(new Set(userIds.filter(Boolean)));
    if (ids.length === 0) return new Map();
    const { data } = await supabase
      .from("public_profiles")
      .select("user_id, name, avatar_url")
      .in("user_id", ids);
    return new Map(
      (data ?? []).map((r: any) => [
        r.user_id as string,
        {
          name: (r.name as string) ?? "사용자",
          avatarUrl: (r.avatar_url as string | null) ?? null,
        },
      ]),
    );
  },

  // 방별 멤버 수 (목록 표시용)
  async memberCounts(roomIds: string[]): Promise<Map<string, number>> {
    if (roomIds.length === 0) return new Map();
    const { data } = await supabase
      .from("chat_room_members")
      .select("room_id")
      .in("room_id", roomIds);
    const map = new Map<string, number>();
    for (const r of (data ?? []) as { room_id: string }[]) {
      map.set(r.room_id, (map.get(r.room_id) ?? 0) + 1);
    }
    return map;
  },

  // 방 진입 시 읽음 처리
  async markRoomRead(roomId: string): Promise<void> {
    await supabase.rpc("mark_room_read", { p_room_id: roomId });
  },

  // 안읽은 그룹/요가원 방 수 (탭 배지용)
  // studioIds 를 주면 그 요가원의 방만 카운트 (네비 배지를 현재 보이는 요가원으로 한정).
  async unreadCount(studioIds?: string[] | null): Promise<number> {
    const { data, error } = await supabase.rpc("chat_unread_count", {
      p_studio_ids: studioIds ?? null,
    });
    if (error) return 0;
    return typeof data === "number" ? data : 0;
  },

  // 방별 최신 메시지 + 안읽음 여부 (목록 미리보기/정렬용)
  async roomDigest(
    roomIds: string[],
    userId: string,
  ): Promise<Map<string, RoomDigest>> {
    const result = new Map<string, RoomDigest>();
    if (roomIds.length === 0) return result;
    const [{ data: members }, { data: msgs }] = await Promise.all([
      supabase
        .from("chat_room_members")
        .select("room_id, last_read_at")
        .in("room_id", roomIds)
        .eq("user_id", userId),
      supabase
        .from("chat_messages")
        .select("room_id, sender_id, body, created_at")
        .in("room_id", roomIds)
        .order("created_at", { ascending: false }),
    ]);
    const readMap = new Map<string, string | null>(
      (members ?? []).map((m: any) => [m.room_id, m.last_read_at]),
    );
    // room별 최신 메시지 1건
    for (const m of (msgs ?? []) as any[]) {
      if (result.has(m.room_id)) continue;
      const readAt = readMap.get(m.room_id) ?? null;
      const unread =
        m.sender_id !== userId && (!readAt || m.created_at > readAt);
      result.set(m.room_id, {
        body: m.body,
        created_at: m.created_at,
        sender_id: m.sender_id,
        unread,
      });
    }
    return result;
  },

  async listHelpful(
    messageIds: string[],
  ): Promise<{ message_id: string; user_id: string }[]> {
    if (messageIds.length === 0) return [];
    const { data, error } = await supabase
      .from("chat_helpful")
      .select("message_id, user_id")
      .in("message_id", messageIds);
    if (error) throw error;
    return (data ?? []) as { message_id: string; user_id: string }[];
  },

  async toggleHelpful(messageId: string, userId: string): Promise<boolean> {
    const { data: existing } = await supabase
      .from("chat_helpful")
      .select("message_id")
      .eq("message_id", messageId)
      .eq("user_id", userId)
      .maybeSingle();
    if (existing) {
      const { error } = await supabase
        .from("chat_helpful")
        .delete()
        .eq("message_id", messageId)
        .eq("user_id", userId);
      if (error) throw error;
      return false;
    }
    const { error } = await supabase
      .from("chat_helpful")
      .insert({ message_id: messageId, user_id: userId });
    if (error) throw error;
    return true;
  },
};
