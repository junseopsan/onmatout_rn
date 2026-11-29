import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ConnectTeacherSheet } from "../../components/student/ConnectTeacherSheet";
import { StudentStudioSwitcher } from "../../components/student/StudentStudioSwitcher";
import { StudioInfoCard } from "../../components/student/StudioInfoCard";
import { WeekDayStrip } from "../../components/student/WeekDayStrip";
import { NotificationBell } from "../../components/ui/NotificationBell";
import { EmptyState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/ListSkeleton";
import { PageHeader } from "../../components/ui/PageHeader";
import { SurfaceCard } from "../../components/ui/SurfaceCard";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { TEXT } from "../../constants/Typography";
import { useRoles } from "../../hooks/useRoles";
import { useStudentStudios } from "../../hooks/useStudentStudios";
import {
  studentBookingApi,
  type MyMembershipInfo,
  type StudioClass,
  type StudioFullInfo,
} from "../../lib/api/studentBooking";
import { yogaTalkApi } from "../../lib/api/yogaTalk";
import {
  membershipPlansApi,
  type MembershipPlan,
} from "../../lib/api/membershipPlans";
import { RootStackParamList } from "../../navigation/types";

type Nav = NativeStackNavigationProp<RootStackParamList>;

type DaySlot = {
  classId: string;
  classTitle: string;
  classLocation: string | null;
  teacherName: string;
  capacity: number | null;
  scheduleId: string;
  startTime: string;
  endTime: string;
  date: string;
};

const DOW_KO = ["일", "월", "화", "수", "목", "금", "토"];

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function formatHHMM(s: string) {
  return s.slice(0, 5);
}

export default function StudentClassesTabScreen() {
  const navigation = useNavigation<Nav>();
  const {
    activeMembership,
    activeStudio,
    memberships,
    loaded: studiosLoaded,
    reloadMemberships,
  } = useStudentStudios();
  const { isTeacher } = useRoles();

  const [selectedDate, setSelectedDate] = useState<Date>(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [classes, setClasses] = useState<StudioClass[]>([]);
  const [teacherNames, setTeacherNames] = useState<Map<string, string>>(
    new Map(),
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);
  const [studioInfo, setStudioInfo] = useState<StudioFullInfo | null>(null);
  const [studioPlans, setStudioPlans] = useState<MembershipPlan[]>([]);
  const [activeMemberships, setActiveMemberships] = useState<
    MyMembershipInfo[]
  >([]);

  const studio = activeStudio;

  // 정보 버튼은 즉시 떠야 한다(깜빡임 방지). studioInfo 가 로드되기 전엔
  // activeMembership 의 요약 정보로 임시 채우고, 로드되면 전체 정보로 교체.
  const studioForCard = useMemo<StudioFullInfo | null>(() => {
    if (studioInfo) return studioInfo;
    if (!activeMembership) return null;
    return {
      id: activeMembership.studio.id,
      name: activeMembership.studio.name,
      location: activeMembership.studio.location,
      map_url: null,
      phone: activeMembership.studio.phone ?? null,
      hours_text: null,
      website_url: null,
      instagram_url: null,
      kakao_url: null,
      description: null,
      policy_text: null,
      pricing_text: null,
      pricing_image_url: null,
      policy_image_url: null,
      description_image_url: null,
      rules_image_url: null,
      photos: [],
      hours_by_day: null,
      bank_account: null,
      qna_enabled: false,
      ownerName: null,
    };
  }, [studioInfo, activeMembership]);

  // 요가원 상세 + 활성 수업권 로드
  useEffect(() => {
    if (!activeMembership) {
      setStudioInfo(null);
      setStudioPlans([]);
      setActiveMemberships([]);
      return;
    }
    let mounted = true;
    Promise.all([
      studentBookingApi.getStudioFullInfo(activeMembership.studio.id),
      studentBookingApi.listActiveMemberships(
        activeMembership.studentProfileId,
      ),
      membershipPlansApi.listByStudio(activeMembership.studio.id, {
        activeOnly: true,
      }),
    ])
      .then(([info, memos, plans]) => {
        if (!mounted) return;
        setStudioInfo(info);
        setActiveMemberships(memos);
        setStudioPlans(plans);
      })
      .catch((e) => console.warn("[ClassesTab] studio info load failed", e));
    return () => {
      mounted = false;
    };
  }, [activeMembership]);

  const loadClasses = useCallback(async () => {
    if (!activeMembership) {
      setClasses([]);
      setTeacherNames(new Map());
      return;
    }
    const { classes: cs, teacherNames: tn } =
      await studentBookingApi.listMyEnrolledClassesWithMeta(
        activeMembership.studentProfileId,
      );
    if (__DEV__) {
      console.log(
        "[ClassesTab] loaded",
        cs.length,
        "classes",
        cs.map((c) => ({
          id: c.id,
          title: c.title,
          schedules: (c.class_schedules ?? []).map((s) => s.day_of_week),
        })),
      );
    }
    setClasses(cs);
    setTeacherNames(tn);
  }, [activeMembership]);

  // 탭 포커스 시 멤버십(요가원 가입/해제)도 최신화 — DB에서 바뀐 가입 상태를 반영.
  // reloadMemberships 는 안정적 참조라 멤버십 변경이 이 effect 를 재트리거하지 않는다.
  // (멤버십 변경 → activeMembership 변경 → 아래 클래스 로딩 effect 가 클래스를 다시 불러옴)
  useFocusEffect(
    useCallback(() => {
      reloadMemberships();
    }, [reloadMemberships]),
  );

  useFocusEffect(
    useCallback(() => {
      if (!studiosLoaded) return;
      setLoading(true);
      loadClasses()
        .catch((e) => console.warn("[ClassesTab] failed", e))
        .finally(() => setLoading(false));
    }, [loadClasses, studiosLoaded]),
  );

  // studiosLoaded가 늦게 true가 되면 useFocusEffect는 다시 트리거 안 되므로 보강.
  // membership 이 없어도(연결된 선생님 없음) loadClasses 가 빈 목록으로 처리하므로
  // 항상 loading 을 풀어준다 — 안 그러면 빈 계정에서 스켈레톤이 멈춰 보인다.
  useEffect(() => {
    if (!studiosLoaded) return;
    setLoading(true);
    loadClasses()
      .catch((e) => console.warn("[ClassesTab] load failed", e))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studiosLoaded, activeMembership?.studentProfileId]);

  // 선택한 날짜 하루치 슬롯만 (시간순)
  const daySlots = useMemo(() => {
    if (classes.length === 0) return [];
    const yyyy = selectedDate.getFullYear();
    const mm = String(selectedDate.getMonth() + 1).padStart(2, "0");
    const dd = String(selectedDate.getDate()).padStart(2, "0");
    const iso = `${yyyy}-${mm}-${dd}`;
    const dow = selectedDate.getDay();
    const slots: DaySlot[] = [];
    for (const c of classes) {
      for (const s of c.class_schedules ?? []) {
        if (s.day_of_week === dow) {
          slots.push({
            classId: c.id,
            classTitle: c.title,
            classLocation: c.location,
            teacherName: teacherNames.get(c.teacher_id) ?? "선생님",
            capacity: c.capacity ?? null,
            scheduleId: s.id,
            startTime: s.start_time,
            endTime: s.end_time,
            date: iso,
          });
        }
      }
    }
    slots.sort((a, b) => (a.startTime < b.startTime ? -1 : 1));
    return slots;
  }, [classes, selectedDate, teacherNames]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadClasses();
    setRefreshing(false);
  }, [loadClasses]);


  const openYogaTalkForClass = async (
    classId: string,
    classTitle: string,
    teacherUserId: string,
  ) => {
    if (!activeMembership) return;
    try {
      const thread = await yogaTalkApi.getOrCreateThread({
        teacherUserId,
        studentProfileId: activeMembership.studentProfileId,
        classId,
        title: `수업, ${classTitle}`,
        category: "class_feedback",
      });
      navigation.navigate("YogaTalkThread", { threadId: thread.id });
    } catch (e: any) {
      Alert.alert("실패", e?.message ?? "잠시 후 다시 시도해 주세요.");
    }
  };

  if (loading && !studio) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <PageHeader />
        <ListSkeleton count={4} rowHeight={92} />
      </SafeAreaView>
    );
  }

  const hasMemberships = memberships.length > 0;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <PageHeader
        eyebrowSlot={
          hasMemberships ? (
            <View style={styles.studioRow}>
              <StudentStudioSwitcher />
              {studioForCard ? (
                <StudioInfoCard
                  studio={studioForCard}
                  memberships={activeMemberships}
                  plans={studioPlans}
                />
              ) : null}
            </View>
          ) : undefined
        }
        trailingSlot={
          <View style={styles.headerActions}>
            {/* 선생님 계정만 — 모드 전환 대신 "내 요가원"으로 바로 이동 */}
            {isTeacher ? (
              <TouchableOpacity
                style={styles.headerIconBtn}
                onPress={() => navigation.navigate("TeacherStudioHome")}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel="내 요가원"
              >
                <Ionicons name="business-outline" size={22} color={COLORS.text} />
              </TouchableOpacity>
            ) : null}
            <NotificationBell />
          </View>
        }
      />

      {!studio ? (
        <EmptyState
          icon="🏠"
          title="아직 연결된 선생님이 없어요"
          description={
            "선생님과 연결하면\n수업 일정을 확인할 수 있어요."
          }
          action={{
            label: "선생님과 연결",
            onPress: () => setConnectOpen(true),
          }}
        />
      ) : (
        <>
          <WeekDayStrip
            selected={selectedDate}
            onSelect={setSelectedDate}
            maxDayOffset={14}
          />

          <FlatList
            data={daySlots}
            keyExtractor={(slot, idx) => `${slot.classId}|${slot.date}-${idx}`}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={COLORS.primary}
              />
            }
            ListEmptyComponent={
              <EmptyState
                icon="🗓️"
                title={
                  classes.length === 0
                    ? "등록된 수업이 없어요"
                    : "이 날은 수업이 없어요"
                }
                description={
                  classes.length === 0
                    ? "선생님이 수업에 등록해주면\n이곳에서 스케줄을 확인할 수 있어요."
                    : "다른 날짜를 선택해 보세요."
                }
              />
            }
            ListFooterComponent={<View style={{ height: SPACING.xxl }} />}
            renderItem={({ item: slot }) => {
              const cap = slot.capacity;
              const isPast = slot.date < todayISO();

              return (
                <SurfaceCard
                  style={
                    isPast ? { ...styles.slot, ...styles.slotPast } : styles.slot
                  }
                >
                  <View style={styles.slotMain}>
                    <Text style={styles.slotTime}>
                      {formatHHMM(slot.startTime)} – {formatHHMM(slot.endTime)}
                    </Text>
                    <Text style={styles.slotTitle} numberOfLines={1}>
                      {slot.classTitle}
                    </Text>
                    <View style={styles.metaRow}>
                      <View style={styles.metaItem}>
                        <Ionicons
                          name="person-outline"
                          size={12}
                          color={COLORS.textSecondary}
                        />
                        <Text style={styles.metaText}>{slot.teacherName}</Text>
                      </View>
                      {cap !== null ? (
                        <View style={styles.capacityChip}>
                          <Ionicons
                            name="people"
                            size={13}
                            color={COLORS.primary}
                          />
                          <Text style={styles.capacityText}>정원 {cap}</Text>
                        </View>
                      ) : null}
                    </View>
                  </View>

                  <View style={styles.slotActions}>
                    <TouchableOpacity
                      onPress={async () => {
                        const c = classes.find((x) => x.id === slot.classId);
                        if (!c) return;
                        openYogaTalkForClass(
                          slot.classId,
                          slot.classTitle,
                          c.teacher_id,
                        );
                      }}
                      style={styles.talkBtn}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons
                        name="chatbubble-ellipses-outline"
                        size={14}
                        color={COLORS.primary}
                      />
                      <Text style={styles.talkBtnText}>요가톡</Text>
                    </TouchableOpacity>
                  </View>
                </SurfaceCard>
              );
            }}
          />
        </>
      )}

      <ConnectTeacherSheet
        visible={connectOpen}
        onClose={() => setConnectOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 6 },
  studioRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  headerIconBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  content: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.sm },
  slot: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: SPACING.sm,
    paddingRight: SPACING.md,
  },
  slotMain: { flex: 1 },
  slotTime: {
    ...TEXT.caption,
    color: COLORS.primary,
    fontWeight: "700",
    fontSize: 12,
    letterSpacing: 0.4,
  },
  slotTitle: { ...TEXT.bodyMed, color: COLORS.text, marginTop: 2 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6, alignItems: "center" },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 3 },
  metaText: { ...TEXT.micro, color: COLORS.textSecondary, fontSize: 11 },
  capacityChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "rgba(139, 92, 246, 0.14)",
  },
  capacityText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: "700",
  },
  slotActions: { alignItems: "stretch", gap: 6 },
  talkBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.pill,
    backgroundColor: "rgba(139, 92, 246, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(139, 92, 246, 0.4)",
    minWidth: 92,
  },
  talkBtnText: { color: COLORS.primary, fontSize: 12, fontWeight: "700" },
  daySectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: SPACING.md,
    marginBottom: 6,
    paddingHorizontal: 2,
  },
  dayDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.border,
  },
  todayDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.primary,
  },
  daySectionTitle: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  daySectionTitleToday: {
    color: COLORS.primary,
  },
  daySectionPast: {
    color: COLORS.textMuted,
  },
  slotPast: {
    opacity: 0.55,
  },
});
