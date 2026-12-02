import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Session } from "@supabase/supabase-js";
import { create } from "zustand";
import { authAPI } from "../lib/api/auth";
import { userAPI } from "../lib/api/user";
import { unregisterPushTokenForDevice } from "../lib/pushTokens";
import { queryClient } from "../lib/queryClient";
import { supabase } from "../lib/supabase";
import {
  AuthState,
  EmailLoginCredentials,
  LoginCredentials,
  User,
  UserProfile,
  VerifyCredentials,
} from "../types/auth";
import { useRoleStore } from "./roleStore";
import { useStudentStudioStore } from "./studentStudioStore";
import { useStudioStore } from "./studioStore";

// 로그인 상태의 기준은 Supabase 세션 하나뿐이다 (supabase-js 가 기기에 저장하고 스스로 갱신한다).
// 이 스토어는 그 세션을 따라가며 화면에 필요한 값(user, 프로필)만 들고 있는다.
//  - 초기화는 앱 전체에서 한 번만 돈다 (initialize 를 여러 번 불러도 같은 작업을 기다린다).
//  - 세션이 사라지면(SIGNED_OUT, 토큰 만료) 바로 로그아웃 상태가 된다.
//  - 프로필은 따로 캐시해 두어, 통신이 느려도 시작 화면에서 이름이 바로 보인다.

/** found: 닉네임 있는 프로필 / missing: 프로필이나 닉네임이 없음(신규) / error: 조회 실패(알 수 없음) */
export type ProfileStatus = "unknown" | "found" | "missing" | "error";

const PROFILE_CACHE_KEY = "auth.profile.v1";
// 예전 버전이 세션과 사용자를 따로 복사해 두던 키. 더 쓰지 않으며 보이면 지운다.
const LEGACY_KEYS = ["user", "session"];
const INIT_TIMEOUT_MS = 8000;

interface AuthStore extends AuthState {
  /** 첫 세션 확인이 끝났는가 (끝나기 전에는 loading 이 true) */
  initialized: boolean;
  profileStatus: ProfileStatus;
  phoneNumber: string | null;

  initialize: () => Promise<void>;
  setUser: (user: User | null) => void;
  setSession: (session: Session | null) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  clearError: () => void;
  signOut: () => Promise<void>;
  /** signOut 과 같다 (회원 탈퇴 뒤 정리 등 예전 호출부 호환) */
  clearSession: () => Promise<void>;
  signInWithEmail: (credentials: EmailLoginCredentials) => Promise<boolean>;
  signInWithPhone: (credentials: LoginCredentials) => Promise<boolean>;
  verifyOTP: (credentials: VerifyCredentials) => Promise<boolean>;
  saveUserProfile: (nickname: string) => Promise<boolean>;
  getUserProfile: () => Promise<UserProfile | null>;
  /** 서버에서 프로필을 다시 읽어 profileStatus 를 갱신한다 */
  refreshProfile: () => Promise<ProfileStatus>;
}

const hasNickname = (p: Partial<UserProfile> | null | undefined) =>
  !!p?.name && p.name.trim() !== "" && p.name !== "null";

type ProfileResult =
  | { status: "found"; profile: UserProfile }
  | { status: "missing" }
  | { status: "error" };

// 조회 실패와 "프로필 없음"을 구분한다. 구분하지 않으면 통신이 잠깐 끊긴 기존 회원을
// 신규 회원으로 보고 닉네임을 새로 만들어 덮어쓰게 된다.
async function fetchProfile(userId: string): Promise<ProfileResult> {
  try {
    const { data, error } = await supabase
      .from("user_profiles")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) return { status: "error" };
    if (!data || !hasNickname(data)) return { status: "missing" };
    return { status: "found", profile: data as UserProfile };
  } catch {
    return { status: "error" };
  }
}

async function readProfileCache(userId: string): Promise<UserProfile | null> {
  try {
    const raw = await AsyncStorage.getItem(PROFILE_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { userId: string; profile: UserProfile };
      return parsed.userId === userId && hasNickname(parsed.profile) ? parsed.profile : null;
    }
    // 예전 버전의 "user" 복사본에 프로필이 있으면 한 번만 이어받는다
    const legacy = await AsyncStorage.getItem("user");
    if (legacy) {
      const u = JSON.parse(legacy) as { id?: string; profile?: UserProfile };
      if (u?.id === userId && hasNickname(u.profile)) return u.profile as UserProfile;
    }
  } catch {
    // 캐시는 없어도 된다
  }
  return null;
}

async function writeProfileCache(userId: string, profile: UserProfile | null) {
  try {
    if (profile) await AsyncStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify({ userId, profile }));
    else await AsyncStorage.removeItem(PROFILE_CACHE_KEY);
  } catch {
    // 캐시는 없어도 된다
  }
}

const toUser = (session: Session, profile: UserProfile | null): User =>
  ({ ...session.user, profile: profile ?? undefined }) as unknown as User;

// 계정이 바뀌거나 로그아웃될 때 이전 계정의 흔적을 지운다
function resetAccountScopedState() {
  useRoleStore.getState().reset();
  useStudioStore.getState().reset();
  useStudentStudioStore.getState().reset();
  queryClient.clear();
}

let initPromise: Promise<void> | null = null;
let listenerRegistered = false;
// 같은 사용자의 세션 반영이 겹치면(로그인 직후 verifyOTP 와 인증 이벤트) 한 번만 한다
let applying: { userId: string; promise: Promise<ProfileStatus> } | null = null;

export const useAuthStore = create<AuthStore>((set, get) => {
  const clearLocal = async () => {
    const hadUser = !!get().user;
    set({ user: null, session: null, profileStatus: "unknown", phoneNumber: null, error: null });
    if (hadUser) resetAccountScopedState();
    try {
      await AsyncStorage.multiRemove([PROFILE_CACHE_KEY, ...LEGACY_KEYS]);
    } catch {
      // 지우지 못해도 다음 로그인 때 덮어쓴다
    }
  };

  /** 세션을 스토어에 반영하고 프로필까지 맞춘다. 캐시된 프로필이 있으면 먼저 보여 준다. */
  const applySession = (session: Session, opts: { waitForProfile: boolean }): Promise<ProfileStatus> => {
    const userId = session.user.id;
    if (applying?.userId === userId) return applying.promise;

    const run = async (): Promise<ProfileStatus> => {
      const previousId = get().user?.id;
      if (previousId && previousId !== userId) resetAccountScopedState();

      const cached = await readProfileCache(userId);
      const hadProfile = get().user?.id === userId && hasNickname(get().user?.profile);
      set({
        session,
        // 이미 같은 사용자의 프로필을 들고 있으면 user 객체를 갈아끼우지 않는다
        user: hadProfile ? get().user : toUser(session, cached),
        profileStatus: cached || hadProfile ? "found" : "unknown",
      });

      const sync = async (): Promise<ProfileStatus> => {
        const result = await fetchProfile(userId);
        if (get().user?.id !== userId) return get().profileStatus; // 그 사이 로그아웃했거나 계정이 바뀜
        if (result.status === "found") {
          set({ user: toUser(get().session ?? session, result.profile), profileStatus: "found" });
          await writeProfileCache(userId, result.profile);
          return "found";
        }
        if (result.status === "missing") {
          set({ user: toUser(get().session ?? session, null), profileStatus: "missing" });
          await writeProfileCache(userId, null);
          return "missing";
        }
        // 조회 실패: 알고 있던 프로필이 있으면 그대로 둔다
        const known = hasNickname(get().user?.profile);
        set({ profileStatus: known ? "found" : "error" });
        return known ? "found" : "error";
      };

      // 캐시가 있으면 기다리지 않고 뒤에서 최신으로 맞춘다 (시작이 빨라진다)
      if (!opts.waitForProfile && (cached || hadProfile)) {
        sync().catch(() => undefined);
        return "found";
      }
      return sync();
    };

    const promise = run().finally(() => {
      if (applying?.promise === promise) applying = null;
    });
    applying = { userId, promise };
    return promise;
  };

  const registerListener = () => {
    if (listenerRegistered) return;
    listenerRegistered = true;
    supabase.auth.onAuthStateChange((event, session) => {
      // 이 콜백 안에서 supabase 를 바로 호출하면 잠금이 걸릴 수 있어 다음 틱으로 미룬다
      setTimeout(() => {
        if (event === "INITIAL_SESSION") return; // initialize 가 처리한다
        if (event === "SIGNED_OUT" || !session) {
          clearLocal();
          return;
        }
        if (event === "TOKEN_REFRESHED" || get().user?.id === session.user.id) {
          // 토큰만 바뀐 경우: user 객체는 그대로 둔다 (갈아끼우면 화면 전체가 다시 그려진다)
          set({ session });
          return;
        }
        applySession(session, { waitForProfile: false }).catch(() => undefined);
      }, 0);
    });
  };

  const doSignOut = async () => {
    set({ loading: true, error: null });
    try {
      // 이 기기의 푸시 토큰부터 지운다 (로그인 상태일 때만 지울 수 있다)
      const userId = get().user?.id;
      if (userId) {
        await Promise.race([
          unregisterPushTokenForDevice(userId),
          new Promise((resolve) => setTimeout(resolve, 3000)),
        ]);
      }
      // 통신이 안 되면 서버 로그아웃은 실패하고 기기에 세션이 남는다.
      // 그 경우에도 기기의 세션은 반드시 지워야 다음 실행 때 다시 로그인되지 않는다.
      const { error } = await supabase.auth.signOut();
      if (error) await supabase.auth.signOut({ scope: "local" });
    } catch {
      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    } finally {
      await clearLocal();
      set({ loading: false });
    }
  };

  return {
    user: null,
    session: null,
    loading: true,
    error: null,
    initialized: false,
    profileStatus: "unknown",
    phoneNumber: null,

    initialize: () => {
      if (initPromise) return initPromise;
      initPromise = (async () => {
        registerListener();
        try {
          // 기기에 저장된 세션을 읽는다 (만료됐으면 supabase-js 가 갱신을 시도한다).
          // 통신이 아주 느릴 때 시작 화면에 갇히지 않게 시간 제한을 둔다.
          const result = await Promise.race([
            supabase.auth.getSession(),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), INIT_TIMEOUT_MS)),
          ]);
          const session = result?.data?.session ?? null;
          if (session) {
            await Promise.race([
              applySession(session, { waitForProfile: false }),
              new Promise((resolve) => setTimeout(resolve, INIT_TIMEOUT_MS)),
            ]);
          } else if (result) {
            // 세션이 확실히 없다 → 로그아웃 상태. (시간 초과면 판단을 미루고 인증 이벤트를 기다린다)
            await clearLocal();
          }
        } catch {
          // 세션을 읽지 못했다. 로그인 화면으로 갈 수 있게 로딩만 끝낸다.
        } finally {
          AsyncStorage.multiRemove(LEGACY_KEYS).catch(() => undefined);
          set({ loading: false, initialized: true });
        }
      })();
      return initPromise;
    },

    setUser: (user) => {
      set({ user });
      if (user?.id && hasNickname(user.profile)) {
        set({ profileStatus: "found" });
        writeProfileCache(user.id, user.profile as UserProfile);
      }
    },
    setSession: (session) => set({ session }),
    setLoading: (loading) => set({ loading }),
    setError: (error) => set({ error }),
    clearError: () => set({ error: null }),

    signOut: doSignOut,
    clearSession: doSignOut,

    // 이메일로 인증 코드 보내기 (이름과 달리 로그인 자체는 verifyOTP 에서 끝난다)
    signInWithEmail: async (credentials) => {
      set({ loading: true, error: null });
      try {
        const response = await authAPI.signInWithEmail(credentials);
        if (!response.success) {
          set({ error: response.message });
          return false;
        }
        const session: Session | null = response.data?.session || response.session || null;
        if (session) await applySession(session, { waitForProfile: true });
        return true;
      } catch (error) {
        set({ error: error instanceof Error ? error.message : "이메일 로그인 요청 실패" });
        return false;
      } finally {
        set({ loading: false });
      }
    },

    // 전화번호로 인증 코드 보내기
    signInWithPhone: async (credentials) => {
      set({ loading: true, error: null });
      try {
        const response = await authAPI.signInWithPhone(credentials);
        if (!response.success) {
          set({ error: response.message });
          return false;
        }
        set({ phoneNumber: credentials.phone });
        return true;
      } catch (error) {
        set({ error: error instanceof Error ? error.message : "로그인 요청 실패" });
        return false;
      } finally {
        set({ loading: false });
      }
    },

    verifyOTP: async (credentials) => {
      set({ loading: true, error: null });
      try {
        const response = await authAPI.verifyOTP(credentials);
        if (!response.success) {
          set({ error: response.message });
          return false;
        }
        const session: Session | null =
          response.data?.session ||
          response.session ||
          (await supabase.auth.getSession()).data.session;
        if (!session) {
          // 세션 없이는 로그인으로 치지 않는다 (이후 모든 요청이 막혀 빈 화면이 된다)
          set({ error: "로그인하지 못했어요. 다시 시도해 주세요." });
          return false;
        }
        // 프로필 상태(found/missing/error)까지 확인한 뒤 돌아간다. 호출한 화면이 그 값으로 다음 화면을 정한다.
        await applySession(session, { waitForProfile: true });
        return true;
      } catch (error) {
        set({ error: error instanceof Error ? error.message : "인증 코드 확인 실패" });
        return false;
      } finally {
        set({ loading: false });
      }
    },

    saveUserProfile: async (nickname) => {
      const currentUser = get().user;
      if (!currentUser) return false;
      try {
        const response = await userAPI.upsertUserProfile(currentUser.id, { name: nickname });
        if (!response.success) return false;
        const profile = {
          ...currentUser.profile,
          ...(response.data || {}),
          name: nickname,
          updated_at: new Date().toISOString(),
        } as UserProfile;
        set({ user: { ...currentUser, profile }, profileStatus: "found" });
        await writeProfileCache(currentUser.id, profile);
        return true;
      } catch {
        return false;
      }
    },

    getUserProfile: async () => {
      const currentUser = get().user;
      if (!currentUser) return null;
      if (hasNickname(currentUser.profile)) return currentUser.profile as UserProfile;
      await get().refreshProfile();
      const profile = get().user?.profile;
      return hasNickname(profile) ? (profile as UserProfile) : null;
    },

    refreshProfile: async () => {
      const session = get().session as Session | null;
      if (!session) return "unknown";
      return applySession(session, { waitForProfile: true });
    },
  };
});
