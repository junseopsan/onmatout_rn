import { create } from "zustand";
import { supabase } from "../lib/supabase";
import type { UserRole } from "../types/role";

interface RoleState {
  roles: UserRole[];
  loading: boolean;
  loaded: boolean;
  error: string | null;
}

interface RoleStore extends RoleState {
  loadRoles: (userId: string) => Promise<void>;
  addRole: (userId: string, role: UserRole) => Promise<boolean>;
  removeRole: (userId: string, role: UserRole) => Promise<boolean>;
  reset: () => void;
}

const initialState: RoleState = {
  roles: [],
  loading: false,
  loaded: false,
  error: null,
};

export const useRoleStore = create<RoleStore>((set, get) => ({
  ...initialState,

  loadRoles: async (userId: string) => {
    set({ loading: true, error: null });
    try {
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId);

      if (error) throw error;

      const roles = (data ?? []).map((r) => r.role as UserRole);
      set({ roles, loading: false, loaded: true });
    } catch (e: any) {
      set({
        error: e.message ?? "역할 정보를 불러오지 못했어요",
        loading: false,
        loaded: true,
      });
    }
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
