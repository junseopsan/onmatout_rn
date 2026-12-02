import { Ionicons } from "@expo/vector-icons";
import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import QRCode from "react-native-qrcode-svg";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "../../components/ui/Button";
import { DetailHeader } from "../../components/ui/DetailHeader";
import { IconBadge } from "../../components/ui/IconBadge";
import { PillInput } from "../../components/ui/PillInput";
import { SectionLabel } from "../../components/ui/SectionLabel";
import { Sheet } from "../../components/ui/Sheet";
import { StatusChip, type StatusKind } from "../../components/ui/StatusChip";
import { SurfaceCard } from "../../components/ui/SurfaceCard";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { FONT, TEXT } from "../../constants/Typography";
import { useAuth } from "../../hooks/useAuth";
import { usePivotStudios } from "../../hooks/usePivotStudios";
import { pivotStudioApi } from "../../lib/api/pivotStudio";
import { teacherApi } from "../../lib/api/teacher";
import { yogaTalkApi } from "../../lib/api/yogaTalk";
import { formatPhone } from "../../lib/format";
import { RootStackParamList } from "../../navigation/types";
import type {
  Attendance,
  Class,
  Membership,
  StudentProfile,
} from "../../types/teacher";
import { kstToday } from "../../lib/utils/date";

type Nav = NativeStackNavigationProp<RootStackParamList>;
type R = RouteProp<RootStackParamList, "TeacherMemberDetail">;

export default function TeacherMemberDetailScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<R>();
  const { user } = useAuth();
  const { activeStudio, isDirectorOfActive } = usePivotStudios();
  const { studentProfileId } = route.params;

  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [membership, setMembership] = useState<Membership | null>(null);
  const [membershipClass, setMembershipClass] = useState<Class | null>(null);
  const [studioName, setStudioName] = useState<string | null>(null);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isTeacherOfStudio, setIsTeacherOfStudio] = useState(false);
  const [promoting, setPromoting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // 빠른 수정: 메모 인라인
  const [memoEditing, setMemoEditing] = useState(false);
  const [memoDraft, setMemoDraft] = useState("");
  const [savingMemo, setSavingMemo] = useState(false);

  const load = useCallback(async () => {
    const [s, m, a, tp] = await Promise.all([
      teacherApi.getStudent(studentProfileId),
      teacherApi.getStudentMembership(studentProfileId),
      teacherApi.listStudentAttendance(studentProfileId, 20),
      user?.id
        ? teacherApi.getMyTeacherProfile(user.id)
        : Promise.resolve(null),
    ]);
    setStudent(s);
    setMembership(m);
    setAttendance(a);
    setStudioName(tp?.studio_name ?? null);

    if (m?.class_id) {
      try {
        const cls = await teacherApi.getClass(m.class_id);
        setMembershipClass(cls);
      } catch {
        setMembershipClass(null);
      }
    } else {
      setMembershipClass(null);
    }

    // 선생님 등록 여부 확인 (active studio 기준)
    if (s.user_id && activeStudio?.id) {
      try {
        const list = await pivotStudioApi.listStudioTeachers(activeStudio.id);
        setIsTeacherOfStudio(
          list.some((r) => r.teacher_id === s.user_id && r.status === "active"),
        );
      } catch {
        setIsTeacherOfStudio(false);
      }
    } else {
      setIsTeacherOfStudio(false);
    }
  }, [studentProfileId, user?.id, activeStudio?.id]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        await load();
      } catch (e) {
        console.warn("[MemberDetail] load failed", e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    run();
    const unsub = navigation.addListener("focus", () => {
      run();
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [navigation, load]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  };

  const promoteToTeacher = async () => {
    if (!student?.user_id || !activeStudio?.id) {
      Alert.alert(
        "등록 불가",
        "수련생이 아직 앱에 가입하지 않았거나 활성 요가원이 없습니다.",
      );
      return;
    }
    Alert.alert(
      "선생님으로 등록",
      `${student.name} 님을 ${activeStudio.name} 요가원의 선생님으로 등록할까요? 수련생 관리와 출석을 도와줄 수 있어요.`,
      [
        { text: "취소", style: "cancel" },
        {
          text: "등록",
          style: "default",
          onPress: async () => {
            setPromoting(true);
            try {
              await pivotStudioApi.promoteStudentToTeacher({
                studioId: activeStudio.id,
                teacherUserId: student.user_id!,
              });
              setIsTeacherOfStudio(true);
              Alert.alert("완료", "선생님으로 등록됐어요.");
            } catch (e: any) {
              Alert.alert("실패", e?.message ?? "잠시 후 다시 시도해 주세요.");
            } finally {
              setPromoting(false);
            }
          },
        },
      ],
    );
  };

  const openYogaTalk = async () => {
    if (!user?.id || !student) return;
    try {
      const thread = await yogaTalkApi.getOrCreateThread({
        teacherUserId: user.id,
        studentProfileId: student.id,
        classId: null,
        title: `${student.name} 님과의 대화`,
        category: "general",
      });
      navigation.navigate("YogaTalkThread", { threadId: thread.id });
    } catch (e: any) {
      Alert.alert("실패", e?.message ?? "잠시 후 다시 시도해 주세요.");
    }
  };

  const handleRemove = () => {
    if (!student) return;
    const isRegistered = !!(student as any).user_id;
    const message = isRegistered
      ? `${student.name} 님을 요가원에서 내보낼까요? 앱 연결이 해제되고 명단에서 보관 처리돼요. 출석, 수련권 등 기록은 보존되고, 같은 번호로 재가입하면 복원돼요.`
      : `${student.name} 님을 명단에서 완전히 삭제할까요? 아직 앱에 가입하지 않은 회원이라 기록과 함께 삭제되며 되돌릴 수 없어요.`;
    Alert.alert(isRegistered ? "요가원에서 내보내기" : "명단에서 삭제", message, [
      { text: "취소", style: "cancel" },
      {
        text: isRegistered ? "내보내기" : "삭제",
        style: "destructive",
        onPress: async () => {
          try {
            await teacherApi.removeStudentFromStudio(student.id);
            navigation.goBack();
          } catch (e: any) {
            Alert.alert("실패", e?.message ?? "잠시 후 다시 시도해 주세요.");
          }
        },
      },
    ]);
  };

  const saveMemo = async () => {
    if (!student) return;
    setSavingMemo(true);
    try {
      const next = memoDraft.trim() || null;
      await teacherApi.updateStudent(student.id, { memo: next } as any);
      setStudent({ ...student, memo: next } as any);
      setMemoEditing(false);
    } catch (e: any) {
      Alert.alert("실패", e?.message ?? "잠시 후 다시 시도해 주세요.");
    } finally {
      setSavingMemo(false);
    }
  };

  const toggleHold = async () => {
    if (!membership) return;
    const paused = membership.status === "paused";
    Alert.alert(
      paused ? "수련권 재개" : "수련권 일시정지",
      paused
        ? "정지된 기간만큼 종료일이 자동으로 연장돼요."
        : "정지하는 동안 사용기한이 멈추고, 재개 시 그만큼 연장돼요.",
      [
        { text: "취소", style: "cancel" },
        {
          text: paused ? "재개" : "일시정지",
          style: paused ? "default" : "destructive",
          onPress: async () => {
            try {
              const updated = paused
                ? await teacherApi.resumeMembership(membership)
                : await teacherApi.holdMembership(membership.id);
              setMembership(updated);
            } catch (e: any) {
              Alert.alert("실패", e?.message ?? "잠시 후 다시 시도해 주세요.");
            }
          },
        },
      ],
    );
  };

  const demoteFromTeacher = async () => {
    if (!student?.user_id || !activeStudio?.id) return;

    const doRemove = async (reason?: string | null) => {
      setPromoting(true);
      try {
        await pivotStudioApi.removeStudioTeacher({
          studioId: activeStudio.id,
          teacherUserId: student.user_id!,
          reason: reason ?? null,
        });
        setIsTeacherOfStudio(false);
      } catch (e: any) {
        Alert.alert("실패", e?.message ?? "잠시 후 다시 시도해 주세요.");
      } finally {
        setPromoting(false);
      }
    };

    if (Platform.OS === "ios" && (Alert as any).prompt) {
      (Alert as any).prompt(
        "선생님 해제",
        `${student.name} 님을 선생님에서 해제할까요? 사유를 남기면 기록됩니다 (선택).`,
        [
          { text: "취소", style: "cancel" },
          {
            text: "해제",
            style: "destructive",
            onPress: (reason?: string) => doRemove(reason),
          },
        ],
        "plain-text",
      );
      return;
    }

    Alert.alert("선생님 해제", `${student.name} 님을 선생님에서 해제할까요?`, [
      { text: "취소", style: "cancel" },
      {
        text: "해제",
        style: "destructive",
        onPress: async () => {
          setPromoting(true);
          try {
            await pivotStudioApi.removeStudioTeacher({
              studioId: activeStudio.id,
              teacherUserId: student.user_id!,
            });
            setIsTeacherOfStudio(false);
          } catch (e: any) {
            Alert.alert("실패", e?.message ?? "잠시 후 다시 시도해 주세요.");
          } finally {
            setPromoting(false);
          }
        },
      },
    ]);
  };

  // 요가원 단위 초대 링크 공유 (가입 시 전화번호로 자동 매칭)
  const shareInvite = async () => {
    const code = activeStudio?.invite_code;
    if (!code) {
      Alert.alert("초대 링크 없음", "요가원 정보를 먼저 만들어 주세요.");
      return;
    }
    await Share.share({
      message: `${activeStudio?.name ?? "요가원"}에 초대합니다.\n\n아래 링크를 누르면 바로 연결돼요. (앱 설치/로그인 필요)\nhttps://onmatout.com/a/${code}`,
    }).catch(() => undefined);
  };

  if (loading || !student) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <DetailHeader
          onBack={() => navigation.goBack()}
          title="수련생"
          serif={false}
        />
        <ActivityIndicator color={COLORS.primary} style={{ marginTop: 80 }} />
      </SafeAreaView>
    );
  }

  // 목록(members-tab)과 동일 기준: status=active 인데 활성 수련권이 없으면 '수련권 없음'
  const todayStr = kstToday();
  const hasActivePass =
    !!membership &&
    membership.status === "active" &&
    membership.end_date >= todayStr &&
    (membership.type === "count"
      ? (membership.used_count ?? 0) < (membership.total_count ?? 0)
      : true);
  const effectiveStatus: StatusKind =
    student.status === "active" && !hasActivePass
      ? "no_pass"
      : (student.status as StatusKind);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <DetailHeader
        onBack={() => navigation.goBack()}
        title="수련생"
        serif={false}
        trailingSlot={
          <TouchableOpacity
            onPress={() => setMenuOpen(true)}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Ionicons
              name="ellipsis-horizontal"
              size={22}
              color={COLORS.text}
            />
          </TouchableOpacity>
        }
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.text}
          />
        }
      >
        {/* Hero */}
        <View style={styles.hero}>
          <View style={styles.heroAvatar}>
            <Text style={styles.heroAvatarText}>{student.name.charAt(0)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <View style={styles.heroNameRow}>
              <Text style={styles.heroName} numberOfLines={1}>
                {student.name}
              </Text>
              <TouchableOpacity
                onPress={() =>
                  navigation.navigate("TeacherMemberStatusHistory", {
                    studentProfileId: student.id,
                  })
                }
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <StatusChip
                  status={effectiveStatus}
                  customLabel={
                    (student as any).custom_status as string | null | undefined
                  }
                  size="md"
                  trailingChevron
                />
              </TouchableOpacity>
            </View>
          </View>
          <TouchableOpacity
            style={styles.talkBtn}
            onPress={openYogaTalk}
            activeOpacity={0.8}
            accessibilityLabel="요가톡 시작"
          >
            <Ionicons name="chatbubbles" size={16} color={COLORS.white} />
            <Text style={styles.talkBtnLabel}>요가톡</Text>
          </TouchableOpacity>
        </View>

        {/* 연락처 + 메모 */}
        <SurfaceCard style={styles.card}>
          <View style={styles.joinChipRow}>
            {student.user_id ? (
              <View style={styles.linkChip}>
                <Ionicons
                  name="checkmark-circle"
                  size={11}
                  color={COLORS.success}
                />
                <Text style={styles.linkChipText}>앱 가입</Text>
              </View>
            ) : (
              <View style={styles.linkChipMuted}>
                <Ionicons name="hourglass" size={11} color={COLORS.warning} />
                <Text style={[styles.linkChipText, { color: COLORS.warning }]}>
                  가입 전
                </Text>
              </View>
            )}
          </View>
          <View style={styles.contactRow}>
            <Ionicons
              name="call-outline"
              size={14}
              color={COLORS.textSecondary}
            />
            <Text style={styles.contactText}>
              {student.phone ? formatPhone(student.phone) : "전화번호 미수집"}
            </Text>
          </View>
          {memoEditing ? (
            <View style={styles.memoEdit}>
              <PillInput
                value={memoDraft}
                onChangeText={setMemoDraft}
                placeholder="메모 입력 (예: 오십견 회복 중)"
                multiline
                autoFocus
              />
              <View style={styles.memoEditActions}>
                <Button
                  title="취소"
                  size="small"
                  variant="secondary"
                  onPress={() => setMemoEditing(false)}
                  style={{ flex: 1 }}
                />
                <Button
                  title="저장"
                  size="small"
                  loading={savingMemo}
                  disabled={savingMemo}
                  onPress={saveMemo}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.memoBlock}
              activeOpacity={0.7}
              onPress={() => {
                setMemoDraft(student.memo ?? "");
                setMemoEditing(true);
              }}
            >
              <Ionicons
                name="document-text-outline"
                size={13}
                color={COLORS.textMuted}
              />
              <Text style={[styles.memo, !student.memo && styles.memoEmpty]}>
                {student.memo || "메모 추가"}
              </Text>
              <Ionicons
                name="create-outline"
                size={16}
                color={COLORS.primary}
              />
            </TouchableOpacity>
          )}
        </SurfaceCard>

        {/* 선생님 승급 (원장만 노출) */}
        {isDirectorOfActive && student.user_id ? (
          <SurfaceCard style={styles.card}>
            <View style={styles.promoteRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.promoteTitle}>
                  {isTeacherOfStudio ? "선생님으로 등록됨" : "선생님으로 등록"}
                </Text>
                <Text style={styles.promoteDesc}>
                  {isTeacherOfStudio
                    ? "이 수련생은 현재 요가원의 선생님이에요.\n출석, 수련생 관리를 도와줄 수 있어요."
                    : "이 수련생을 현재 요가원의 선생님으로 등록하면\n출석, 수련생 관리를 함께 할 수 있어요."}
                </Text>
              </View>
              <Button
                title={isTeacherOfStudio ? "해제" : "승급"}
                size="small"
                variant={isTeacherOfStudio ? "secondary" : "primary"}
                loading={promoting}
                disabled={promoting}
                onPress={
                  isTeacherOfStudio ? demoteFromTeacher : promoteToTeacher
                }
              />
            </View>
          </SurfaceCard>
        ) : null}

        {/* Membership */}
        <View style={styles.section}>
          <SectionLabel
            trailing={
              <TouchableOpacity
                style={styles.sectionAction}
                onPress={() =>
                  navigation.navigate("TeacherMembershipCreate", {
                    studentProfileId: student.id,
                  })
                }
              >
                <Text style={styles.sectionActionText}>+ 발급</Text>
              </TouchableOpacity>
            }
          >
            수련권
          </SectionLabel>
          {membership ? (
            <SurfaceCard style={styles.card}>
              {/* Row 1: 요가원 칩(좌) + 유형 칩(우) */}
              <View style={styles.mClassRow}>
                {studioName ? (
                  <View style={styles.studioChip}>
                    <Text style={styles.studioChipText} numberOfLines={1}>
                      {studioName}
                    </Text>
                  </View>
                ) : (
                  <View />
                )}
                <MembershipTypePill m={membership} />
              </View>
              {/* Row 2: 수련권 이름(좌) + 일시정지/재개(우) */}
              <View style={styles.mTitleRow}>
                <Text
                  style={[styles.mClassTitle, { flex: 1 }]}
                  numberOfLines={1}
                >
                  {membership.plan_name ??
                    (membershipClass ? membershipClass.title : "수련권")}
                </Text>
                {isDirectorOfActive ? (
                  <TouchableOpacity
                    style={styles.holdBtn}
                    onPress={toggleHold}
                    activeOpacity={0.85}
                  >
                    <Ionicons
                      name={
                        membership.status === "paused"
                          ? "play-outline"
                          : "pause-outline"
                      }
                      size={14}
                      color={COLORS.text}
                    />
                    <Text style={styles.holdBtnText}>
                      {membership.status === "paused" ? "재개" : "일시정지"}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              {/* 서브: 기간 + 일시정지 표시 */}
              <View style={styles.mSubRow}>
                <Text style={styles.mDateRange}>
                  {membership.start_date.slice(5)} ~{" "}
                  {membership.end_date.slice(5)}
                </Text>
                {membership.status === "paused" ? (
                  <View style={styles.pausedChip}>
                    <Ionicons name="pause" size={12} color={COLORS.warning} />
                    <Text style={styles.pausedChipText}>일시정지됨</Text>
                  </View>
                ) : null}
              </View>
              <MembershipBlock m={membership} />

              <TouchableOpacity
                style={styles.mAttendanceLink}
                onPress={() =>
                  navigation.navigate("TeacherMemberAttendance", {
                    studentProfileId: student.id,
                  })
                }
                activeOpacity={0.7}
              >
                <IconBadge
                  name="list-outline"
                  size={26}
                  color={COLORS.primary}
                />
                <Text style={styles.mAttendanceLinkText}>
                  {attendance.length > 0
                    ? `이 수련권 출석 ${attendance.length}건 보기`
                    : "출석 내역 보기"}
                </Text>
                <Ionicons
                  name="chevron-forward"
                  size={14}
                  color={COLORS.textMuted}
                />
              </TouchableOpacity>
            </SurfaceCard>
          ) : (
            <SurfaceCard style={styles.card}>
              <Text style={styles.empty}>발급된 수련권이 없어요.</Text>
            </SurfaceCard>
          )}
        </View>

        {/* 요가원 초대 카드 (앱 미가입 시만) - 화면 최하단 */}
        {!student.user_id && activeStudio?.invite_code ? (
          <View style={styles.section}>
            <SurfaceCard style={styles.inviteCard}>
              <View style={styles.inviteHead}>
                <Ionicons
                  name="qr-code-outline"
                  size={14}
                  color={COLORS.primary}
                />
                <Text style={styles.inviteCardLabel}>요가원 초대</Text>
              </View>

              <View style={styles.qrWrap}>
                <View style={styles.qrBox}>
                  <QRCode
                    value={`https://onmatout.com/a/${activeStudio.invite_code}`}
                    size={150}
                    backgroundColor="#FFFFFF"
                    color="#0A0A0A"
                  />
                </View>
                <Text style={styles.qrHint}>
                  이 회원이 QR이나 링크로 가입하면 전화번호로 자동 연결돼요.
                </Text>
              </View>

              <TouchableOpacity
                style={styles.inviteShareFull}
                onPress={shareInvite}
                activeOpacity={0.85}
              >
                <Ionicons
                  name="share-outline"
                  size={16}
                  color={COLORS.primary}
                />
                <Text style={styles.inviteShareFullText}>초대 링크 공유</Text>
              </TouchableOpacity>
            </SurfaceCard>
          </View>
        ) : null}

        <View style={{ height: SPACING.xxl }} />
      </ScrollView>

      <Sheet
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={student.name}
        scrollable={false}
      >
        <TouchableOpacity
          style={styles.menuRow}
          activeOpacity={0.7}
          onPress={() => {
            setMenuOpen(false);
            navigation.navigate("TeacherMemberEdit", {
              studentProfileId: student.id,
            });
          }}
        >
          <Ionicons name="create-outline" size={20} color={COLORS.text} />
          <Text style={styles.menuText}>수정</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.menuRow}
          activeOpacity={0.7}
          onPress={() => {
            setMenuOpen(false);
            handleRemove();
          }}
        >
          <Ionicons name="exit-outline" size={20} color={COLORS.error} />
          <Text style={[styles.menuText, { color: COLORS.error }]}>
            요가원에서 내보내기
          </Text>
        </TouchableOpacity>
      </Sheet>

    </SafeAreaView>
  );
}

function MembershipTypePill({ m }: { m: Membership }) {
  let icon: keyof typeof Ionicons.glyphMap = "ticket";
  let label = "횟수권";
  if (m.type === "period_weekly") {
    icon = "calendar";
    label = `주 ${m.weekly_limit}회`;
  } else if (m.type === "period_unlimited") {
    icon = "infinite";
    label = "무제한";
  }
  return (
    <View style={styles.mTypePill}>
      <Ionicons name={icon} size={11} color={COLORS.primary} />
      <Text style={styles.mTypePillText}>{label}</Text>
    </View>
  );
}

function MembershipBlock({ m }: { m: Membership }) {
  if (m.type === "count") {
    const total = m.total_count ?? 0;
    const pct = total > 0 ? Math.min(100, (m.used_count / total) * 100) : 0;
    return (
      <View style={{ gap: 6 }}>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${pct}%` }]} />
        </View>
        <Text style={styles.mValue}>
          사용 {m.used_count}/{total}회
        </Text>
      </View>
    );
  }
  return null;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
  },
  menuText: { color: COLORS.text, fontSize: 16, fontFamily: FONT.sansSemiBold },
  content: {
    paddingHorizontal: SPACING.gutter,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xxl,
  },
  card: { marginBottom: SPACING.md },
  section: { marginTop: SPACING.lg },
  statusLinkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  statusLinkText: { ...TEXT.bodyMed, color: COLORS.text, fontFamily: FONT.sansBold },
  statusLinkSub: {
    ...TEXT.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  hero: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: SPACING.md,
    paddingHorizontal: 4,
    marginBottom: SPACING.md,
  },
  heroAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  heroAvatarText: {
    color: COLORS.white,
    fontSize: 26,
    fontFamily: FONT.sansBold,
  },
  heroName: {
    color: COLORS.text,
    fontSize: 20,
    fontFamily: FONT.sansBold,
    flexShrink: 1,
  },
  heroNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  heroChips: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  statusChipTap: { flexDirection: "row", alignItems: "center", gap: 2 },
  joinChipRow: {
    flexDirection: "row",
    marginBottom: 8,
  },
  linkChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "rgba(34, 197, 94, 0.14)",
  },
  linkChipMuted: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "rgba(245, 158, 11, 0.14)",
  },
  linkChipText: {
    color: COLORS.success,
    fontSize: 11,
    fontFamily: FONT.sansBold,
  },
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  contactText: {
    color: COLORS.text,
    fontSize: 14,
    fontFamily: FONT.sans,
    flex: 1,
  },
  memoBlock: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: SPACING.sm,
    paddingTop: SPACING.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  memo: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontFamily: FONT.sansRegular,
    lineHeight: 19,
    flex: 1,
  },
  memoEmpty: { color: COLORS.textMuted },
  memoEdit: {
    marginTop: SPACING.sm,
    paddingTop: SPACING.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  memoEditActions: { flexDirection: "row", gap: SPACING.sm },
  statusOpt: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
  },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  statusOptText: { color: COLORS.text, fontSize: 16, fontFamily: FONT.sansSemiBold },
  statusCustomRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  inviteCard: {
    marginBottom: SPACING.md,
    gap: 8,
  },
  qrWrap: {
    alignItems: "center",
    gap: 8,
    marginTop: 6,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  qrBox: {
    padding: 10,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
  },
  qrHint: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontFamily: FONT.sansRegular,
  },
  inviteHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  inviteCardLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontFamily: FONT.sansBold,
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  inviteShareFull: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(139, 92, 246, 0.4)",
    backgroundColor: "rgba(139, 92, 246, 0.1)",
  },
  inviteShareFullText: {
    color: COLORS.primary,
    fontSize: 14,
    fontFamily: FONT.sansBold,
  },
  metaLabel: { ...TEXT.caption, color: COLORS.textSecondary, width: 90 },
  promoteRow: { flexDirection: "row", alignItems: "center", gap: SPACING.md },
  promoteTitle: { ...TEXT.bodyMed, color: COLORS.text, marginBottom: 4 },
  promoteDesc: { ...TEXT.caption, color: COLORS.textSecondary, lineHeight: 18 },
  talkBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(139, 92, 246, 0.85)",
  },
  talkBtnLabel: {
    color: COLORS.white,
    fontSize: 12,
    fontFamily: FONT.sansBold,
    letterSpacing: 0.2,
  },
  empty: { ...TEXT.caption, color: COLORS.textSecondary },
  sectionAction: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primary,
  },
  sectionActionText: {
    color: COLORS.white,
    fontSize: 12,
    fontFamily: FONT.sansBold,
  },
  mContextLine: {
    ...TEXT.caption,
    color: COLORS.textSecondary,
    marginBottom: SPACING.sm,
  },
  mClassRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    marginBottom: 8,
  },
  mTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 6,
  },
  mSubRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  studioChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceDark,
    borderWidth: 1,
    borderColor: COLORS.border,
    maxWidth: 160,
  },
  studioChipText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontFamily: FONT.sansBold,
  },
  mClassTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontFamily: FONT.sansBold,
    flex: 1,
  },
  holdRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
  },
  pausedChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "rgba(245, 158, 11, 0.16)",
  },
  pausedChipText: { color: COLORS.warning, fontSize: 11, fontFamily: FONT.sansBold },
  holdBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceDark,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  holdBtnText: { color: COLORS.text, fontSize: 12, fontFamily: FONT.sansBold },
  mAttendanceLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  mAttendanceLinkText: {
    color: COLORS.primary,
    fontSize: 12,
    fontFamily: FONT.sansBold,
    flex: 1,
  },
  mHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  mTypePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "rgba(139, 92, 246, 0.16)",
  },
  mTypePillText: {
    color: COLORS.primary,
    fontSize: 11,
    fontFamily: FONT.sansBold,
  },
  mDateRange: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontFamily: FONT.sansSemiBold,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.06)",
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: COLORS.primary,
    borderRadius: 3,
  },
  mValue: {
    color: COLORS.text,
    fontSize: 13,
    fontFamily: FONT.sansBold,
  },
  mTitle: { ...TEXT.caption, color: COLORS.textSecondary, marginBottom: 4 },
  mMeta: { ...TEXT.caption, color: COLORS.textSecondary, marginTop: 4 },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: SPACING.md,
  },
  linkIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "rgba(139, 92, 246, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  linkTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontFamily: FONT.sansBold,
  },
  linkSub: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontFamily: FONT.sansRegular,
    marginTop: 2,
  },
  attendanceRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    gap: 10,
  },
  rowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  attendanceDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  attendanceDate: {
    color: COLORS.text,
    fontSize: 13,
    fontFamily: FONT.sansSemiBold,
    flex: 1,
  },
  attendancePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  attendancePillText: {
    fontSize: 11,
    fontFamily: FONT.sansBold,
  },
  deductedMini: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  deductedMiniText: {
    color: COLORS.primary,
    fontSize: 11,
    fontFamily: FONT.sansBold,
  },
});
