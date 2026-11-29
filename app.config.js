// Dynamic Expo config — app.json 을 base 로 하고 supabase URL/Key 만 override.
//
// 결정 우선순위:
//   1. .env 의 EXPO_PUBLIC_SUPABASE_URL / KEY (있으면 그거 사용)
//   2. fallback → app.json 의 main (production) hardcoded
//
// dev Supabase 프로젝트는 삭제됨(2026-11) — 로컬/EAS 모두 main 을 사용한다.

const baseConfig = require("./app.json");

// 앱 버전 — version 과 runtimeVersion 의 단일 진실 소스. (hilly_rn 동일 패턴)
// 여기만 올리면 마케팅 버전과 OTA 런타임 버전이 함께 올라간다.
const APP_VERSION = "2.0.4";

module.exports = () => {
  const envSupabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const envSupabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  const supabaseUrl = envSupabaseUrl || baseConfig.expo.extra.supabaseUrl;

  const supabasePublishableKey =
    envSupabaseKey || baseConfig.expo.extra.supabasePublishableKey;

  return {
    ...baseConfig.expo,
    version: APP_VERSION,
    runtimeVersion: APP_VERSION,
    ios: {
      ...baseConfig.expo.ios,
      // EAS 빌드는 appVersionSource: remote + autoIncrement 가 우선. 아래는 로컬/네이티브 기본값.
      buildNumber:
        process.env.IOS_BUILD_NUMBER ?? baseConfig.expo.ios.buildNumber,
    },
    android: {
      ...baseConfig.expo.android,
      versionCode: Number(
        process.env.ANDROID_VERSION_CODE ?? baseConfig.expo.android.versionCode,
      ),
    },
    updates: {
      ...baseConfig.expo.updates,
      checkAutomatically: "ON_LOAD",
      fallbackToCacheTimeout: 0,
    },
    extra: {
      ...baseConfig.expo.extra,
      supabaseUrl,
      supabasePublishableKey,
    },
  };
};
