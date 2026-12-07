import AsyncStorage from "@react-native-async-storage/async-storage";

// 온보딩을 본 적이 있는지 (사용자별, 기기별).
// 온보딩 내용을 크게 바꾸면 버전을 올려 이미 가입한 사람에게도 한 번 더 보여 준다.
const ONBOARDING_VERSION = 2;
const key = (userId: string) => `onboarding_seen_v${ONBOARDING_VERSION}:${userId}`;

export async function hasSeenOnboarding(userId: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(key(userId))) === "1";
  } catch {
    // 저장소를 못 읽으면 다시 보여 주지 않는다 (매번 뜨는 것보다 낫다)
    return true;
  }
}

export async function markOnboardingSeen(userId: string): Promise<void> {
  try {
    await AsyncStorage.setItem(key(userId), "1");
  } catch {
    // 다음에 한 번 더 보일 뿐이라 무시한다
  }
}
