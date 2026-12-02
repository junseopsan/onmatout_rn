import { create } from "zustand";
import { supabase } from "../lib/supabase";
import type { UserRole } from "../types/role";

interface RoleState {
  roles: UserRole[];
  loading: boolean;
  loaded: boolean;
  /** 지금 들고 있는 역할이 누구의 것인지 */
  loadedFor: string | null;
  error: string | null;
}

interface RoleStore extends RoleState {
  loadRoles: (userId: string, force?: boolean) => Promise<void>;
  addRole: (userId: string, role: UserRole) => Promise<boolean>;
  removeRole: (userId: string, role: UserRole) => Promise<boolean>;
  reset: () => void;
}

const initialState: RoleState = {
  roles: [],
  loading: false,
  loaded: false,
  loadedFor: null,
  error: null,
};

let inFlight: { userId: string; promise: Promise<void> } | null = null;

export const useRoleStore = create<RoleStore>((set, get) => ({
  ...initialState,

  // force 가 아니면: 이미 이 사용자의 역할을 불러왔거나 불러오는 중이면 다시 요청하지 않는다.
  // (useRoles 를 쓰는 화면마다 호출하므로, 막지 않으면 화면 하나에 같은 조회가 여러 번 나간다)
  loadRoles: async (userId: string, force = false) => {
    if (!force && get().loadedFor === userId && get().loaded) return;
    if (inFlight?.userId === userId) return inFlight.promise;
    const promise = (async () => {
      set({ loading: true, error: null });
      try {
        const { data, error } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", userId);
        if (error) throw error;
        const roles = (data ?? []).map((r) => r.role as UserRole);
        set({ roles, loading: false, loaded: true, loadedFor: userId });
      } catch (e: any) {
        // 조회 실패는 "역할 없음"이 아니다. loaded 를 올리지 않아 다음 기회에 다시 시도한다.
        // (올려 버리면 통신이 잠깐 끊긴 선생님이 수련생으로 굳고, 수련생 역할이 자동으로 붙는다)
        set({ error: e.message ?? "역할 정보를 불러오지 못했어요", loading: false });
      }
    })().finally(() => {
      if (inFlight?.promise === promise) inFlight = null;
    });
    inFlight = { userId, promise };
    return promise;
  },

  addRole: async (userId: string, role: UserRole) => {
    try {
      const { error } = await supabase
        .from("user_roles")
        .upsert({ user_id: userId, role }, { onConflict: "user_id,role" });
      if (error) throw error;

      const current = get().roles;
      const next = current.includes(role) ? current : [...current, role];
      set({ roles: next });

      return true;
    } catch (e: any) {
      set({ error: e.message ?? "역할을 추가하지 못했어요" });
      return false;
    }
  },

  removeRole: async (userId: string, role: UserRole) => {
    try {
      // 마지막 역할은 제거 불가 (최소 1개 유지)
      if (get().roles.length <= 1) {
        set({ error: "마지막 역할은 제거할 수 없어요" });
        return false;
      }
      const { error } = await supabase
        .from("user_roles")
        .delete()
        .eq("user_id", userId)
        .eq("role", role);
      if (error) throw error;

      const next = get().roles.filter((r) => r !== role);
      set({ roles: next });

      return true;
    } catch (e: any) {
      set({ error: e.message ?? "역할을 제거하지 못했어요" });
      return false;
    }
  },

  reset: () => {
    set(initialState);
  },
}));
