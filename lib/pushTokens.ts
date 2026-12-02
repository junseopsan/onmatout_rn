import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { supabase } from "./supabase";

// 포그라운드(앱 실행 중)에서도 푸시를 배너/목록에 표시
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// 푸시 토큰 등록 — 인증된 사용자가 처음 화면 진입할 때 호출.
// Expo Go 환경에서는 토큰 발급 안 됨 (SDK 53+).
export async function registerPushTokenForUser(userId: string): Promise<void> {
  try {
    if (Constants.executionEnvironment === "storeClient") {
      // Expo Go — 푸시 미지원
      return;
    }

    const settings = await Notifications.getPermissionsAsync();
    let status = settings.status;
    if (status !== "granted") {
      const req = await Notifications.requestPermissionsAsync();
      status = req.status;
    }
    if (status !== "granted") return;

    // Android 채널 (요가톡)
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("yoga-talk", {
        name: "요가톡",
        importance: Notifications.AndroidImportance.HIGH,
      });
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      (Constants as any).easConfig?.projectId;
    const tokenRes = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    const token = tokenRes.data;
    if (!token) return;

    await supabase.from("user_push_tokens").upsert(
      {
        user_id: userId,
        token,
        platform: Platform.OS,
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: "user_id,token" },
    );
  } catch (e) {
    // 실패는 silently
    console.warn("[push] register failed", e);
  }
}

// 로그아웃할 때 이 기기의 푸시 토큰을 지운다.
// 지우지 않으면 같은 기기에 다른 사람이 로그인해도 이전 사람의 알림이 계속 온다.
// 권한을 새로 묻지는 않는다(이미 허용된 경우에만 토큰을 알 수 있다). 실패해도 로그아웃은 계속한다.
export async function unregisterPushTokenForDevice(userId: string): Promise<void> {
  try {
    if (Constants.executionEnvironment === "storeClient") return;
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") return;
    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      (Constants as any).easConfig?.projectId;
    const tokenRes = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    if (!tokenRes.data) return;
    await supabase
      .from("user_push_tokens")
      .delete()
      .eq("user_id", userId)
      .eq("token", tokenRes.data);
  } catch (e) {
    console.warn("[push] unregister failed", e);
  }
}
