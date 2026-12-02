import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import Constants from "expo-constants";

// Supabase 환경 변수에서 설정 가져오기 (여러 소스에서 시도)
// Android에서는 process.env가 제대로 작동하지 않을 수 있으므로
// Constants.expoConfig?.extra를 우선 확인
const supabaseUrl =
  Constants.expoConfig?.extra?.supabaseUrl ||
  process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabasePublishableKey =
  Constants.expoConfig?.extra?.supabasePublishableKey ||
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// 환경 변수 검증
if (!supabaseUrl || !supabasePublishableKey) {
  console.error("❌ Supabase 환경 변수가 설정되지 않았습니다.");
  console.error("다음 환경 변수를 설정해주세요:");
  console.error("- EXPO_PUBLIC_SUPABASE_URL");
  console.error("- EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  console.error("");
  console.error("방법 1: .env 파일 생성");
  console.error("방법 2: app.json의 extra 섹션에 추가");
  console.error("방법 3: expo start 시 환경 변수 전달");
  console.error("");
  console.error("디버깅 정보:");
  console.error("- Constants.expoConfig?.extra:", Constants.expoConfig?.extra);
  console.error("- process.env.EXPO_PUBLIC_SUPABASE_URL:", process.env.EXPO_PUBLIC_SUPABASE_URL);

  throw new Error(
    "Supabase 환경 변수가 설정되지 않았습니다. .env 파일을 생성하거나 환경 변수를 설정해주세요."
  );
}

// 디버깅용 로그 (개발 환경에서만)
if (__DEV__) {
  console.log("✅ Supabase 환경 변수 로드 성공");
  console.log("- URL:", supabaseUrl ? `${supabaseUrl.substring(0, 30)}...` : "없음");
  console.log("- Publishable Key:", supabasePublishableKey ? `${supabasePublishableKey.substring(0, 20)}...` : "없음");
}

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    storage: AsyncStorage,
    // 백그라운드 후 복귀 시 토큰이 만료된 채로 남지 않도록 자동 갱신 활성화
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// API 호출 전에 로그인 여부와 사용자 id 를 얻는다.
// getSession 은 기기에 저장된 세션을 읽고, 만료됐으면 supabase-js 가 알아서 갱신한다.
// (예전에는 호출마다 서버에 사용자 확인을 한 번 더 보내 좋아요 한 번에 요청이 여러 개 나갔다.
//  누가 무엇을 할 수 있는지는 DB 규칙이 지키므로 여기서 다시 확인할 필요가 없다.)
export const ensureAuthenticated = async (): Promise<{
  userId: string;
  session: any;
} | null> => {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.user) return null;
    return { userId: session.user.id, session };
  } catch {
    return null;
  }
};
