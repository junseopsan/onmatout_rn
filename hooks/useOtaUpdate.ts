import { useEffect } from "react";

/**
 * EAS Update OTA 체크 (조용한 적용 — hilly_rn 방식)
 * - 앱 시작 시 업데이트 확인 → 있으면 백그라운드 다운로드만.
 * - 재시작 알림 없음: 받은 업데이트는 다음 콜드스타트에 자동 적용(유저 모르게).
 *   → 잦은 콘텐츠 OTA 를 매번 재시작 알림 없이 배포 가능.
 * - 긴급 업데이트는 별도 app_versions 강제 게이트(ForceUpdateScreen)로 처리.
 * - 개발 환경(__DEV__)에서는 동작하지 않음.
 */
export function useOtaUpdate() {
  useEffect(() => {
    if (__DEV__) return;
    void checkForOtaUpdate();
  }, []);
}

async function checkForOtaUpdate() {
  try {
    // expo-updates는 네이티브 모듈이므로 런타임 require
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Updates = require("expo-updates") as typeof import("expo-updates");

    // Expo Go / development build에서는 업데이트 체크 불필요
    if (!Updates.isEnabled) return;

    const result = await Updates.checkForUpdateAsync();
    if (!result.isAvailable) return;

    // 조용히 받아두기만 — 다음 앱 실행 때 자동 적용됨(재시작 알림/강제 리로드 없음).
    await Updates.fetchUpdateAsync();
  } catch {
    // 네트워크 오류 등 — 조용히 무시
  }
}
