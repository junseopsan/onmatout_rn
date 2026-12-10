import { NavigationContainer } from "@react-navigation/native";
import { QueryClientProvider } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useRef, useState } from "react";
import { Linking } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { useAuth } from "../hooks/useAuth";
import { useOtaUpdate } from "../hooks/useOtaUpdate";
import { useRoles } from "../hooks/useRoles";
import { invitesApi } from "../lib/api/invites";
import { extractInviteCode } from "../lib/invite";
import { getGrantedCoords } from "../lib/location";
import { hasSeenOnboarding } from "../lib/onboarding";
import { parseRoutineIdFromUrl } from "../lib/links";
import { registerPushTokenForUser } from "../lib/pushTokens";
import { queryClient } from "../lib/queryClient";
import { generateNickname } from "../lib/utils/nicknameGenerator";
import { useAuthStore } from "../stores/authStore";
import AppNavigator, { navigationRef } from "../navigation";
import { AppThemeProvider } from "./_layout";

// 부팅/인증 흐름 중인 라우트 — 여기 머무는 동안엔 초대 처리를 보류한다.
const INFLIGHT_ROUTES = new Set([
  "AppContainer",
  "Auth",
  "Verify",
  "Onboarding",
]);

// 지금 보이는 화면 이름 (reset/이동마다 갱신). 부팅이나 로그인 흐름이 끝났는지 판단하는 데 쓴다.
function useCurrentRouteName() {
  const [routeName, setRouteName] = useState<string | null>(null);
  useEffect(() => {
    const update = () =>
      setRouteName(
        navigationRef.isReady()
          ? navigationRef.getCurrentRoute()?.name ?? null
          : null,
      );
    update();
    const unsub = navigationRef.addListener("state", update);
    return () => {
      if (typeof unsub === "function") unsub();
    };
  }, []);
  return routeName;
}

// 로그인 상태에 따라 앱이 켜져 있는 내내 해야 하는 일들.
// 시작 화면(AppContainer)은 첫 이동 뒤 사라지므로 거기에 두면 그 뒤로는 동작하지 않는다.
//  - 로그인 상태 초기화 (앱 전체에서 한 번)
//  - 푸시 토큰 등록 (게스트로 켠 뒤 로그인해도 바로 등록)
//  - 푸시 알림을 눌렀을 때 화면 이동 (앱 사용 중, 백그라운드, 종료 상태 모두)
//  - 역할이 없는 신규 계정에 수련생 역할 부여, 닉네임이 없는 계정에 닉네임 만들기
function SessionEffects() {
  const { isAuthenticated, loading: authLoading, user } = useAuth();
  const profileStatus = useAuthStore((st) => st.profileStatus);
  const { needsRoleSelection, addRole } = useRoles();
  const routeName = useCurrentRouteName();
  const [pendingPush, setPendingPush] = useState<Record<string, any> | null>(null);
  const stable = !!routeName && !INFLIGHT_ROUTES.has(routeName) && navigationRef.isReady();

  useEffect(() => {
    useAuthStore.getState().initialize();
  }, []);

  // 온보딩: 이번 온보딩을 아직 안 본 로그인 사용자에게 한 번 보여 준다 (이미 가입한 사람 포함).
  // 새로 가입한 사람은 인증 직후 온보딩으로 가고, 그때 본 것으로 남는다.
  const onboardingCheckedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!isAuthenticated || !user?.id || !stable) return;
    if (onboardingCheckedFor.current === user.id) return;
    onboardingCheckedFor.current = user.id;
    hasSeenOnboarding(user.id).then((seen) => {
      if (!seen && navigationRef.isReady()) navigationRef.navigate("Onboarding");
    });
  }, [isAuthenticated, user?.id, stable]);

  // 푸시 토큰: 로그인한 사용자가 바뀔 때마다 한 번. 설정에서 푸시를 끈 사람은 등록하지 않는다.
  const pushRegisteredFor = useRef<string | null>(null);
  useEffect(() => {
    if (!user?.id) {
      pushRegisteredFor.current = null;
      return;
    }
    if (pushRegisteredFor.current === user.id) return;
    pushRegisteredFor.current = user.id;
    if ((user.profile as any)?.push_notifications !== false) {
      registerPushTokenForUser(user.id).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // "근처 선생님에게 보이기"를 켠 사람은 앱을 켤 때 위치를 새로 남긴다 (오래된 위치로는 찾지 못한다).
  // 권한을 이미 허용한 경우에만 하고, 여기서 권한을 새로 묻지 않는다.
  const locationFor = useRef<string | null>(null);
  useEffect(() => {
    if (!user?.id || locationFor.current === user.id) return;
    locationFor.current = user.id;
    (async () => {
      if (!(await invitesApi.getDiscoverable(user.id))) return;
      const coords = await getGrantedCoords();
      if (coords) await invitesApi.updateLocation(coords.lat, coords.lng);
    })().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // 역할이 하나도 없는 계정은 수련생으로 시작 (조회에 성공했을 때만 판단한다)
  const defaultingRoleFor = useRef<string | null>(null);
  useEffect(() => {
    if (!user?.id || !needsRoleSelection || defaultingRoleFor.current === user.id) return;
    defaultingRoleFor.current = user.id;
    addRole("student").then((ok) => {
      if (!ok) defaultingRoleFor.current = null;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, needsRoleSelection]);

  // 닉네임이 없는 계정(가입 도중 앱을 끈 경우 등)은 요가 테마 닉네임을 만들어 준다.
  // 서버에서 "없음"을 확인했을 때만 한다. 조회 실패일 때 만들면 기존 닉네임을 덮어쓴다.
  const nicknameFor = useRef<string | null>(null);
  useEffect(() => {
    if (!user?.id || profileStatus !== "missing" || !stable) return;
    if (nicknameFor.current === user.id) return;
    nicknameFor.current = user.id;
    generateNickname()
      .then((name) => useAuthStore.getState().saveUserProfile(name))
      .catch(() => undefined);
  }, [user?.id, profileStatus, stable]);

  // 푸시 알림을 누름: 받은 내용을 보관했다가, 부팅이나 로그인 흐름이 끝난 화면에서 이동한다.
  // (바로 이동하면 시작 화면의 reset 이 덮어써서 열린 화면이 사라진다)
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      setPendingPush(response.notification.request.content.data ?? {});
    });
    // 종료 상태에서 알림을 눌러 켠 경우
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response) setPendingPush(response.notification.request.content.data ?? {});
      })
      .catch(() => undefined);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!pendingPush || authLoading || !stable) return;
    if (!isAuthenticated) {
      setPendingPush(null);
      return;
    }
    const data = pendingPush;
    setPendingPush(null);
    try {
      if (data.dm_thread_id) {
        // 수련자와의 1:1 대화 새 메시지
        navigationRef.navigate("DmThread", { threadId: data.dm_thread_id });
      } else if (data.thread_id) {
        navigationRef.navigate("YogaTalkThread", { threadId: data.thread_id });
      } else if (data.room_id) {
        // 요가원 전체방, 그룹방의 새 메시지 알림
        navigationRef.navigate("ChatRoom", { roomId: data.room_id });
      } else {
        navigationRef.navigate("Notifications");
      }
    } catch {
      // 이동하지 못해도 앱은 계속 쓴다
    }
  }, [pendingPush, authLoading, stable, isAuthenticated]);

  return null;
}

// 초대 딥링크 전체 처리 (cold/warm, 로그인/미로그인).
// NavigationContainer 바로 아래 루트에 있어 reset 으로 언마운트되지 않으므로,
// 받은 코드를 로그인 과정까지 보관했다가 연결할 수 있다.
//  - 로그인 상태 + 부팅/인증 흐름이 끝남 → AuthMatch 로 이동(연결)
//  - 미로그인 → 로그인(Auth) 으로 유도, 코드는 보관 → 로그인 후 위 분기에서 연결
function InviteLinkListener() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [pendingCode, setPendingCode] = useState<string | null>(null);
  const [pendingRoutine, setPendingRoutine] = useState<string | null>(null);
  const routeName = useCurrentRouteName();
  const promptedForRef = useRef<string | null>(null);

  // 코드/시퀀스 캡처: cold(getInitialURL) + warm(url 이벤트)
  useEffect(() => {
    const onUrl = (url: string | null) => {
      const code = extractInviteCode(url);
      if (code) setPendingCode(code);
      const routineId = parseRoutineIdFromUrl(url);
      if (routineId) setPendingRoutine(routineId);
    };
    Linking.getInitialURL().then(onUrl).catch(() => undefined);
    const sub = Linking.addEventListener("url", ({ url }) => onUrl(url));
    return () => sub.remove();
  }, []);

  // 소비: 부팅/인증 흐름이 끝난 안정된 화면에서만 처리
  useEffect(() => {
    if (authLoading) return;
    if (!routeName || INFLIGHT_ROUTES.has(routeName)) return;
    if (!navigationRef.isReady()) return;

    // 1) 초대 코드
    if (pendingCode) {
      if (isAuthenticated) {
        promptedForRef.current = null;
        setPendingCode(null);
        navigationRef.navigate("AuthMatch", { inviteCode: pendingCode });
      } else if (promptedForRef.current !== pendingCode) {
        // 게스트가 초대를 받음 → 로그인 유도. 코드는 보관(로그인 완료 후 연결).
        promptedForRef.current = pendingCode;
        navigationRef.navigate("Auth");
      }
      return;
    }

    // 2) 시퀀스 공유 링크 — 로그인 상태에서만 해당 시퀀스 상세(뷰어)로 이동
    //    (수신자가 비소유자일 수 있어 뷰어 화면으로 보냄. 보관 후 로그인 시 소비)
    if (pendingRoutine && isAuthenticated) {
      const routineId = pendingRoutine;
      setPendingRoutine(null);
      navigationRef.navigate("StudentRoutineDetail", { routineId });
    }
  }, [pendingCode, pendingRoutine, isAuthenticated, authLoading, routeName]);

  return null;
}

export default function App() {
  // OTA(EAS Update): 조용히 다운로드만 하고 다음 콜드스타트에 자동 적용 (재시작 알림 없음)
  useOtaUpdate();
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <SafeAreaProvider>
          <AppThemeProvider>
            <NavigationContainer ref={navigationRef}>
              <StatusBar style="light" />
              <AppNavigator />
              <SessionEffects />
              <InviteLinkListener />
            </NavigationContainer>
          </AppThemeProvider>
        </SafeAreaProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
