import { useAuthStore } from "../stores/authStore";

// 로그인 상태를 읽는 훅. 초기화는 앱 최상위(app/index.tsx)에서 한 번만 한다.
// (예전에는 이 훅을 쓰는 화면마다 초기화를 불러 앱을 켤 때 세 번씩 돌았다)
export const useAuth = () => {
  const {
    user,
    session,
    loading,
    error,
    setUser,
    setSession,
    setLoading,
    setError,
    clearError,
    clearSession,
  } = useAuthStore();

  return {
    user,
    session,
    loading,
    error,
    isAuthenticated: !!user,
    setUser,
    setSession,
    setLoading,
    setError,
    clearError,
    clearSession,
  };
};
