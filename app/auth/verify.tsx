import { useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useEffect, useState } from "react";
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { COLORS } from "../../constants/Colors";
import { useNotification } from "../../contexts/NotificationContext";
import { RootStackParamList } from "../../navigation/types";
import { useAuthStore } from "../../stores/authStore";
import { useRoleStore } from "../../stores/roleStore";
import { generateNickname } from "../../lib/utils/nicknameGenerator";
import { FONT } from "../../constants/Typography";

// +821012345678 -> 010 1234 5678 (보이는 용도만)
function displayPhone(p: string) {
  const local = p.startsWith("+82") ? `0${p.slice(3)}` : p;
  const d = local.replace(/[^0-9]/g, "");
  return d.length === 11 ? `${d.slice(0, 3)} ${d.slice(3, 7)} ${d.slice(7)}` : local;
}

export default function VerifyScreen() {
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const [timeLeft, setTimeLeft] = useState(180); // 3분
  const [canResend, setCanResend] = useState(false);

  const route = useRoute();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { showSnackbar } = useNotification();
  const insets = useSafeAreaInsets();

  const {
    verifyOTP,
    signInWithEmail,
    signInWithPhone,
    loading,
    error,
    clearError,
    getUserProfile,
  } = useAuthStore();

  // 라우트 파라미터에서 이메일 또는 전화번호 가져오기
  const email = (route.params as any)?.email || "";
  const phone = (route.params as any)?.phone || "";
  const toastMessage = (route.params as any)?.toastMessage as
    | string
    | undefined;
  const toastType = (route.params as any)?.toastType as
    | "success"
    | "error"
    | "info"
    | "warning"
    | undefined;
  const [initialToastShown, setInitialToastShown] = useState(false);

  // 타이머 효과
  useEffect(() => {
    if (timeLeft > 0) {
      const timer = setTimeout(() => setTimeLeft(timeLeft - 1), 1000);
      return () => clearTimeout(timer);
    } else {
      setCanResend(true);
    }
  }, [timeLeft]);

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs
      .toString()
      .padStart(2, "0")}`;
  };

  const handleCodeChange = (text: string) => {
    // 숫자만 입력 가능
    const numbers = text.replace(/[^0-9]/g, "");
    setCode(numbers);
    setCodeError("");
    clearError();
  };

  const handleVerify = async () => {
    // iOS에서 키보드를 먼저 닫기
    Keyboard.dismiss();

    if (!code.trim()) {
      setCodeError("인증 코드를 입력해주세요.");
      return;
    }

    if (code.length !== 6) {
      setCodeError("6자리 인증 코드를 입력해주세요.");
      return;
    }

    if (!email && !phone) {
      showSnackbar(
        "이메일 또는 전화번호 정보가 없습니다. 다시 로그인해주세요.",
        "error"
      );
      navigation.goBack();
      return;
    }

    try {
      const success = await verifyOTP({ email, phone, code });

      if (success) {
        showSnackbar("인증되었습니다.", "success");

        // verifyOTP 가 프로필까지 확인하고 돌아온다: found(기존 회원) / missing(신규) / error(조회 실패).
        // 조회 실패를 신규로 보면 기존 회원의 닉네임을 새로 만들어 덮어쓰게 되므로 구분한다.
        let status = useAuthStore.getState().profileStatus;
        for (let i = 0; i < 2 && status === "error"; i++) {
          await new Promise((resolve) => setTimeout(resolve, 800));
          status = await useAuthStore.getState().refreshProfile();
        }

        if (status === "missing") {
          // 신규 회원 → 요가 테마 랜덤 닉네임 자동 생성 후 온보딩으로
          try {
            const nickname = await generateNickname();
            await useAuthStore.getState().saveUserProfile(nickname);
            const uid = useAuthStore.getState().user?.id;
            if (uid) {
              await useRoleStore
                .getState()
                .addRole(uid, "student")
                .catch(() => undefined);
            }
          } catch (e) {
            console.warn("닉네임 자동 생성 실패", e);
          }
          navigation.reset({
            index: 0,
            routes: [{ name: "Onboarding" }],
          });
        } else {
          // 기존 회원. 프로필을 끝내 읽지 못한 경우에도 들어가게 하고(로그인은 됐다),
          // 닉네임은 건드리지 않는다. 연결이 돌아오면 앱이 다시 확인한다.
          navigation.reset({
            index: 0,
            routes: [{ name: "TabNavigator" }],
          });
        }
      } else {
        // authStore에서 설정된 에러 메시지 사용
        const currentError = useAuthStore.getState().error;
        const errorMessage = currentError || "인증 코드가 올바르지 않습니다.";

        // 에러 메시지에 따른 분류 (더 구체적인 조건을 먼저 체크)
        if (
          currentError &&
          currentError.includes("올바르지 않거나 만료되었습니다")
        ) {
          // 잘못된 코드 입력 시 확인 버튼만 표시 (Supabase의 일반적인 invalid token 에러)
          Alert.alert("인증 코드 오류", errorMessage, [
            {
              text: "확인",
              onPress: () => {
                setCode(""); // 코드 필드 클리어
              },
            },
          ]);
        } else if (
          currentError &&
          currentError.includes("새로운 코드를 요청해주세요")
        ) {
          // 명확한 만료 메시지인 경우에만 재전송 옵션 제공
          Alert.alert("인증 코드 만료", errorMessage, [
            {
              text: "재전송",
              onPress: () => {
                setTimeLeft(180);
                setCanResend(false);
                setCode("");
                handleResend();
              },
            },
            { text: "취소" },
          ]);
        } else {
          // 기타 에러는 스낵바로 표시
          showSnackbar(errorMessage, "error");
        }
      }
    } catch {
      showSnackbar("인증 중 오류가 발생했습니다. 다시 시도해주세요.", "error");
    }
  };

  // 전화번호 입력 화면에서 전달된 스낵바 메시지를 최초 진입 시 한 번만 표시
  useEffect(() => {
    if (!initialToastShown && toastMessage) {
      setInitialToastShown(true);
      setTimeout(() => {
        showSnackbar(toastMessage, toastType || "success");
      }, 60);
    }
  }, [initialToastShown, toastMessage, toastType, showSnackbar]);

  const handleResend = async () => {
    if (!canResend || (!email && !phone)) return;

    try {
      let success = false;
      if (email) {
        success = await signInWithEmail({ email });
      } else if (phone) {
        success = await signInWithPhone({ phone });
      }

      if (success) {
        setTimeLeft(180);
        setCanResend(false);
        setCode("");
        showSnackbar("인증 코드가 재전송되었습니다.", "success");
      } else {
        showSnackbar("인증 코드 재전송에 실패했습니다.", "error");
      }
    } catch {
      showSnackbar("재전송 중 오류가 발생했습니다.", "error");
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.background }}>
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}
    >
      <ScrollView
        style={{ flex: 1, backgroundColor: COLORS.background }}
        contentContainerStyle={{ flexGrow: 1, padding: 24 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flex: 1, justifyContent: "center" }}>
          {/* Header */}
          <View style={{ marginBottom: 48, alignItems: "center" }}>
            <Text
              style={{
                fontSize: 32,
                fontFamily: FONT.sansBold,
                color: COLORS.text,
                marginBottom: 8,
              }}
            >
              인증 코드 입력
            </Text>
            <Text
              style={{
                fontSize: 16,
                fontFamily: FONT.sansRegular,
                color: COLORS.textSecondary,
                textAlign: "center",
                marginBottom: 16,
              }}
            >
              {email
                ? `${email} 로 전송된`
                : phone
                ? `${displayPhone(phone)} 로 전송된`
                : "전송된"}{" "}
              {"\n"}6자리 인증 코드를 입력해주세요
            </Text>
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={{ marginBottom: 16 }}
            >
              <Text
                style={{
                  fontSize: 14,
                  fontFamily: FONT.sansSemiBold,
                  color: COLORS.textSecondary,
                  textDecorationLine: "underline",
                }}
              >
                {phone ? "번호 다시 입력" : "다시 입력"}
              </Text>
            </TouchableOpacity>

            {/* 타이머 */}
            <Text
              style={{
                fontSize: 16,
                color: COLORS.accent,
                fontFamily: FONT.sansSemiBold,
                marginTop: 8,
              }}
            >
              남은 시간: {formatTime(timeLeft)}
            </Text>
          </View>

          {/* Form */}
          <View style={{ marginBottom: 32 }}>
            <Input
              label="인증 코드"
              placeholder="000000"
              value={code}
              onChangeText={handleCodeChange}
              keyboardType="numeric"
              error={codeError || error || undefined}
              style={{ marginBottom: 24 }}
              inputStyle={{
                fontSize: 24,
                fontFamily: FONT.sansRegular,
                textAlign: "center",
                // 입력된 숫자는 약간만 간격을 주고,
                // placeholder 가 지나치게 벌어져 보이지 않도록 작은 값 사용
                letterSpacing: 2,
              }}
            />

            <Button
              title="인증하기"
              onPress={handleVerify}
              loading={loading}
              disabled={code.length !== 6 || loading}
              size="large"
            />
          </View>

          {/* 재전송 */}
          <View style={{ alignItems: "center" }}>
            <Text
              style={{
                fontSize: 14,
                fontFamily: FONT.sansRegular,
                color: COLORS.textSecondary,
                marginBottom: 8,
              }}
            >
              인증 코드를 받지 못하셨나요?
            </Text>
            <Button
              title={canResend ? "인증 코드 재전송" : "재전송 대기 중"}
              onPress={handleResend}
              variant="outline"
              size="small"
              disabled={!canResend}
              style={{ marginBottom: 16 }}
            />
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
      {/* 번호를 잘못 넣었을 때 로그인 화면으로 돌아가 다시 적는다 (입력한 번호는 남아 있음) */}
      <TouchableOpacity
        onPress={() => navigation.goBack()}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        style={{ position: "absolute", top: insets.top + 8, left: 16, padding: 4 }}
        accessibilityLabel="뒤로"
      >
        <Ionicons name="chevron-back" size={26} color={COLORS.text} />
      </TouchableOpacity>
    </View>
  );
}
