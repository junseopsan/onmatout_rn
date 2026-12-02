import { QueryClient } from "@tanstack/react-query";

// 앱 전체가 함께 쓰는 쿼리 캐시. 로그아웃이나 계정 전환 때 authStore 가 비운다
// (이전 계정의 목록이 다음 계정에 잠깐 보이지 않게).
//
// 포그라운드 복귀 시 세션 갱신은 Supabase 클라이언트의 autoRefreshToken 이 담당한다.
// refetchOnWindowFocus 는 끈다 — 복귀할 때마다 화면이 로딩으로 돌아가 "재시작된 듯" 보였다.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
      retry: 2,
      refetchOnWindowFocus: false,
    },
  },
});
