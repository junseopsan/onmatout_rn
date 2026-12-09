import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useQueryClient } from "@tanstack/react-query";
import Constants from "expo-constants";
import { registerPushTokenForUser, unregisterPushTokenForDevice } from "../lib/pushTokens";
import { supabase } from "../lib/supabase";
import * as Notifications from "expo-notifications";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { AlertDialog } from "../components/ui/AlertDialog";
import { COLORS } from "../constants/Colors";
import { useNotification } from "../contexts/NotificationContext";
import { useAuth } from "../hooks/useAuth";
import { useRoles } from "../hooks/useRoles";
import { kbApi } from "../lib/api/kb";
import { legalAPI } from "../lib/api/legal";
import { userAPI } from "../lib/api/user";
import { RootStackParamList } from "../navigation/types";
import { useAuthStore } from "../stores/authStore";
import { FONT } from "../constants/Typography";

export default function SettingsScreen() {
  const { user } = useAuth();
  const { roles, addRole, removeRole } = useRoles();
  const { getUserProfile, clearSession, signOut } = useAuthStore();
  const { showSnackbar } = useNotification();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const queryClient = useQueryClient();

  // 알림 설정 상태
  const [pushNotifications, setPushNotifications] = useState(true);
  const [notificationPermissionStatus, setNotificationPermissionStatus] =
    useState<string>("unknown");
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [teacherSaving, setTeacherSaving] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  // 탈퇴 안내 문구: legal_documents(account_deletion) 서버 조회, 실패 시 기본값 유지.
  const [deletionMessage, setDeletionMessage] = useState<string>(
    "탈퇴하면 프로필, 역할, 수련 기록, 시퀀스, 수련생 연결, 채팅 등 회원님의 모든 데이터와 계정이 영구 삭제되며 복구할 수 없습니다. 계속하시겠어요?",
  );

  useEffect(() => {
    let alive = true;
    legalAPI.getDoc("account_deletion").then((d) => {
      if (alive && d?.body) setDeletionMessage(d.body);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    kbApi
      .isAdmin()
      .then(setIsAdmin)
      .catch(() => undefined);
  }, [user?.id]);

  const toggleTeacher = async (on: boolean) => {
    if (teacherSaving) return;
    setTeacherSaving(true);
    // 역할은 하나 이상 있어야 해서, 선생님 역할만 있던 계정은 수련생 역할을 먼저 넣는다
    if (!on && !roles.includes("student")) await addRole("student");
    const ok = on ? await addRole("teacher") : await removeRole("teacher");
    setTeacherSaving(false);
    if (!ok) showSnackbar("변경하지 못했어요. 다시 시도해 주세요.", "error");
  };

  // 알림 권한 상태 확인
  useEffect(() => {
    const checkNotificationPermission = async () => {
      // Expo Go에서는 알림 기능 사용 불가 (SDK 53+)
      if (Constants.executionEnvironment === "storeClient") {
        setNotificationPermissionStatus("denied");
        return;
      }

      try {
        const { status } = await Notifications.getPermissionsAsync();
        setNotificationPermissionStatus(status);
        console.log("설정: 알림 권한 상태:", status);
      } catch {
        setNotificationPermissionStatus("unknown");
      }
    };

    checkNotificationPermission();
  }, []);

  // 사용자 프로필 가져오기
  useEffect(() => {
    const loadUserProfile = async () => {
      if (user) {
        try {
          const profile = await getUserProfile();

          // 프로필에서 알림 설정 로드
          if (profile) {
            setPushNotifications(profile.push_notifications ?? true);
          }
        } catch {}
      }
    };

    loadUserProfile();
  }, [user, getUserProfile]);

  // 알림 권한 요청
  const requestNotificationPermissions = async () => {
    // Expo Go에서는 알림 기능 사용 불가 (SDK 53+)
    if (Constants.executionEnvironment === "storeClient") {
      showSnackbar(
        "Expo Go에서는 알림 기능을 사용할 수 없습니다. 개발 빌드를 사용해주세요.",
        "warning",
      );
      return false;
    }

    try {
      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync("default", {
          name: "default",
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: "#FF231F7C",
        });
      }

      const { status: existingStatus } =
        await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      if (existingStatus !== "granted") {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      if (finalStatus !== "granted") {
        // Android에서만 설정으로 이동 팝업 표시
        if (Platform.OS === "android") {
          Alert.alert(
            "알림 권한 필요",
            "알림을 받으려면 알림 권한을 허용해주세요.",
            [
              { text: "취소", style: "cancel" },
              {
                text: "설정으로 이동",
                onPress: () => Linking.openSettings(),
              },
            ],
          );
        } else {
          showSnackbar("알림을 받으려면 알림 권한을 허용해주세요.", "warning");
        }
        return false;
      }

      return true;
    } catch (error) {
      console.log("알림 권한 요청 실패:", error);
      return false;
    }
  };

  const handleLogout = async () => {
    try {
      setIsLoggingOut(true);
      await signOut();
      queryClient.clear();
      navigation.reset({
        index: 0,
        routes: [{ name: "Auth" }],
      });
    } catch (error: any) {
      showSnackbar(
        error?.message || "로그아웃에 실패했습니다. 다시 시도해주세요.",
        "error",
      );
    } finally {
      setIsLoggingOut(false);
    }
  };

  const confirmLogout = () => {
    AlertDialog.confirm(
      "로그아웃",
      "정말로 로그아웃하시겠습니까?",
      handleLogout,
      () => {},
      "로그아웃",
      "취소",
    );
  };

  // 푸시 알림 켜기/끄기 — 설정을 프로필에 저장하고, 이 기기의 푸시 토큰을 등록하거나 지운다.
  // (토큰이 없으면 서버가 이 기기로 보낼 수 없으므로 끄면 바로 알림이 멈춘다)
  const updateNotificationSettings = async (_type: "push", value: boolean) => {
    if (!user) return;
    try {
      if (value) {
        const hasPermission = await requestNotificationPermissions();
        if (!hasPermission) {
          setPushNotifications(false);
          return;
        }
        await registerPushTokenForUser(user.id);
      } else {
        await unregisterPushTokenForDevice(user.id);
      }
      const { error } = await supabase
        .from("user_profiles")
        .update({ push_notifications: value })
        .eq("user_id", user.id);
      if (error) throw error;
      showSnackbar(value ? "푸시 알림을 켰어요." : "푸시 알림을 껐어요.", "info");
    } catch {
      // 저장하지 못했으면 스위치를 원래대로
      setPushNotifications(!value);
      showSnackbar("알림 설정을 저장하지 못했어요.", "error");
    }
  };

  const handlePrivacyPolicy = () => {
    navigation.navigate("PrivacyPolicy");
  };

  const handleTermsOfService = () => {
    navigation.navigate("TermsOfService");
  };

  const confirmDeleteAccount = () => {
    AlertDialog.confirm(
      "회원 탈퇴",
      deletionMessage,
      async () => {
        setIsDeletingAccount(true);
        try {
          const result = await userAPI.deleteAccount();
          if (result.success) {
            showSnackbar("계정이 삭제되었습니다.", "success");
            await clearSession();
            navigation.reset({
              index: 0,
              routes: [{ name: "Auth" }],
            });
          } else {
            showSnackbar(
              result.message || "계정을 삭제할 수 없습니다. 다시 시도해주세요.",
              "error",
            );
          }
        } catch {
          showSnackbar("계정 삭제 중 오류가 발생했습니다.", "error");
        } finally {
          setIsDeletingAccount(false);
        }
      },
      undefined,
      "탈퇴하기",
      "취소",
    );
  };

  return (
    <View style={styles.container}>
      {/* 헤더 */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>설정</Text>
        <View style={styles.placeholder} />
      </View>

      <ScrollView style={styles.content}>
        <View style={styles.settingsContainer}>
          {/* 알림 설정 섹션 */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>알림 설정</Text>
          </View>

          <View style={styles.settingItem}>
            <View style={styles.settingContent}>
              <Text style={styles.settingText}>푸시 알림</Text>
              <Text style={styles.settingDescription}>
                새로운 기능, 업데이트 및 중요 알림
              </Text>
              {notificationPermissionStatus === "denied" && (
                <Text style={styles.permissionWarning}>
                  알림 권한이 거부되었습니다. 설정에서 허용해주세요.
                </Text>
              )}
            </View>
            <Switch
              value={pushNotifications}
              onValueChange={(value) => {
                setPushNotifications(value);
                updateNotificationSettings("push", value);
              }}
              trackColor={{ false: COLORS.surface, true: COLORS.primary }}
              thumbColor={pushNotifications ? "white" : COLORS.textSecondary}
            />
          </View>

          {/* 앱 섹션 */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>앱</Text>
          </View>

          <TouchableOpacity
            style={styles.settingItem}
            onPress={() => Linking.openSettings()}
          >
            <View style={styles.settingContent}>
              <Text style={styles.settingText}>앱 설정 열기</Text>
              <Text style={styles.settingDescription}>
                알림, 권한 등 기기의 앱 설정으로 이동해요.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.textSecondary} />
          </TouchableOpacity>

          {/* 요가 선생님 표시: 고민 게시판 댓글에 "요가 선생님"으로 보인다 */}
          {user ? (
            <>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>요가 선생님</Text>
              </View>
              <View style={styles.settingItem}>
                <View style={styles.settingContent}>
                  <Text style={styles.settingText}>요가 선생님으로 표시</Text>
                  <Text style={styles.settingDescription}>
                    요가를 가르치는 분이라면 켜 주세요. 고민 게시판에 다는 댓글에
                    요가 선생님 표시가 붙어요.
                  </Text>
                </View>
                <Switch
                  value={roles.includes("teacher")}
                  onValueChange={toggleTeacher}
                  disabled={teacherSaving}
                  trackColor={{ false: COLORS.border, true: COLORS.primary }}
                  thumbColor={COLORS.white}
                />
              </View>
            </>
          ) : null}

          {/* 관리자 — 앱 어드민에게만 노출 */}
          {isAdmin ? (
            <>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>관리자</Text>
              </View>
              <TouchableOpacity
                style={styles.settingItem}
                onPress={() => navigation.navigate("KbReview")}
              >
                <View style={styles.settingContent}>
                  <Text style={styles.settingText}>지식베이스 검수</Text>
                  <Text style={styles.settingDescription}>
                    수련생이 도움됐어요를 누른 선생님 답변을 익명으로 일반화해
                    지식베이스에 적재합니다.
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={COLORS.textSecondary} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.settingItem}
                onPress={() => navigation.navigate("Onboarding")}
              >
                <View style={styles.settingContent}>
                  <Text style={styles.settingText}>온보딩 다시 보기</Text>
                  <Text style={styles.settingDescription}>
                    가입 시 보이는 온보딩 화면을 다시 확인합니다.
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </>
          ) : null}

          {/* 고객지원 섹션 */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>고객지원</Text>
          </View>

          <TouchableOpacity
            style={styles.settingItem}
            onPress={() => navigation.navigate("CreateSupportRequest")}
          >
            <View style={styles.settingContent}>
              <Text style={styles.settingText}>건의사항</Text>
              <Text style={styles.settingDescription}>
                버그 신고, 기능 제안, 문의사항을 남겨주세요
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.textSecondary} />
          </TouchableOpacity>

          {/* 약관 및 정책 섹션 */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>약관 및 정책</Text>
          </View>

          <TouchableOpacity
            style={styles.settingItem}
            onPress={handlePrivacyPolicy}
          >
            <View style={styles.settingContent}>
              <Text style={styles.settingText}>개인정보 처리방침</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.settingItem}
            onPress={handleTermsOfService}
          >
            <View style={styles.settingContent}>
              <Text style={styles.settingText}>이용약관</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.textSecondary} />
          </TouchableOpacity>

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>계정</Text>
          </View>

          <TouchableOpacity
            style={[styles.settingItem, isLoggingOut && styles.disabledItem]}
            onPress={confirmLogout}
            disabled={isLoggingOut}
          >
            <View style={styles.settingContent}>
              <Text style={styles.settingText}>로그아웃</Text>
              <Text style={styles.settingDescription}>
                현재 계정에서 로그아웃합니다.
              </Text>
            </View>
            {isLoggingOut ? (
              <ActivityIndicator size="small" color={COLORS.textSecondary} />
            ) : (
              <Ionicons name="chevron-forward" size={18} color={COLORS.textSecondary} />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.settingItem,
              styles.dangerItem,
              isDeletingAccount && styles.disabledItem,
            ]}
            onPress={confirmDeleteAccount}
            disabled={isDeletingAccount}
          >
            <View style={styles.settingContent}>
              <Text style={[styles.settingText, styles.dangerText]}>
                회원 탈퇴
              </Text>
              <Text
                style={[styles.settingDescription, styles.dangerDescription]}
              >
                모든 개인 데이터와 수련 기록이 영구 삭제됩니다.
              </Text>
            </View>
            {isDeletingAccount ? (
              <ActivityIndicator size="small" color={COLORS.error} />
            ) : (
              <Ionicons name="chevron-forward" size={18} color={COLORS.error} />
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 60, // 상태바 높이 + 여백
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surface,
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 24,
    fontFamily: FONT.sansBold,
    color: COLORS.text,
  },
  placeholder: {
    width: 40, // 뒤로가기 버튼과 같은 크기로 균형 맞춤
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingBottom: 100,
  },
  settingsContainer: {
    marginBottom: 32,
  },
  sectionHeader: {
    marginTop: 26,
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  sectionTitle: {
    fontSize: 12,
    fontFamily: FONT.sansBold,
    color: COLORS.textSecondary,
    letterSpacing: 0.6,
  },
  settingItem: {
    backgroundColor: COLORS.surface,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  settingContent: {
    flex: 1,
  },
  settingText: {
    fontSize: 16,
    color: COLORS.text,
    fontFamily: FONT.sans,
  },
  settingDescription: {
    fontSize: 14,
    fontFamily: FONT.sansRegular,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  dangerItem: {
    borderWidth: 1,
    borderColor: "rgba(239, 68, 68, 0.3)",
    backgroundColor: "rgba(239, 68, 68, 0.08)",
  },
  dangerText: {
    color: "#F87171",
    fontFamily: FONT.sansSemiBold,
  },
  dangerDescription: {
    color: "#FCA5A5",
  },
  disabledItem: {
    opacity: 0.6,
  },
  permissionWarning: {
    fontSize: 12,
    color: "#FF6B6B",
    marginTop: 4,
    fontFamily: FONT.sans,
  },
});
