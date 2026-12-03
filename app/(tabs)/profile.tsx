import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useQueryClient } from "@tanstack/react-query";
import React, { Fragment, useCallback, useMemo, useState } from "react";
import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Reanimated from "react-native-reanimated";
import { TAB_BAR_HEIGHT } from "../../components/navigation/OnmatoutTabBar";
import { NotificationBell } from "../../components/ui/NotificationBell";
import { CollapsingTop } from "../../components/ui/CollapsingTop";
import { useCollapsingTop } from "../../hooks/useCollapsingTop";
import DatePickerModal from "../../components/DatePickerModal";
import SimpleRecordCard from "../../components/SimpleRecordCard";
import StoryShareModal from "../../components/StoryShareModal";
import { MyStudioCard } from "../../components/student/MyStudioCard";
import { COLORS } from "../../constants/Colors";
import { SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { useAuth } from "../../hooks/useAuth";
import { useProfileStats } from "../../hooks/useDashboard";
import { addDays, kstDateString, kstToday } from "../../lib/utils/date";
import { RootStackParamList } from "../../navigation/types";
import { useAuthStore } from "../../stores/authStore";
import { CardProgress } from "../../components/record/CardProgress";
import { CardWall } from "../../components/record/CardWall";
import { collectCards, openCardDates } from "../../lib/cards";
import { LoadingDots } from "../../components/ui/LoadingDots";
import { AddRecordMenu } from "../../components/record/AddRecordMenu";

export default function ProfileScreen() {
  const collapsing = useCollapsingTop(true);
  const { isAuthenticated, loading } = useAuth();
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  // authStore의 프로필 사용 (로컬 state 제거)

  // 보기 모드: 'all' = 전체 수련 기록(기본), 'month' = 해당 연월만
  const [viewMode, setViewMode] = useState<"all" | "month">("all");
  // 모은 카드 벽으로 볼지, 날짜순 글 목록으로 볼지
  const [wallMode, setWallMode] = useState<"cards" | "list">("cards");
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [storyShareVisible, setStoryShareVisible] = useState(false);

  // 프로필 통계 + 전체 수련 기록 (allRecords로 통계, 리스트 모두 사용)
  const userId = user?.id;
  const { allRecords, isLoading, refetch } = useProfileStats(userId);

  // 정렬, 월 필터, 통계는 모두 "수련한 날"(practice_date) 기준.
  // 작성 시각(created_at)으로 세면 지난 날짜로 쓴 기록이나 지난 날짜 출석 기록이 엉뚱한 주에 들어간다.
  const practiceDay = (r: { date?: string; practice_date?: string; created_at: string }) =>
    (r.practice_date || r.date || kstDateString(r.created_at)).slice(0, 10);

  const sortedAllRecords = [...(allRecords || [])].sort((x, y) => {
    const dx = practiceDay(x);
    const dy = practiceDay(y);
    if (dx !== dy) return dx < dy ? 1 : -1;
    return new Date(y.created_at).getTime() - new Date(x.created_at).getTime();
  });

  const monthKey = `${selectedYear}-${String(selectedMonth).padStart(2, "0")}`;
  // 모은 카드 (서로 다른 아사나, 최근 순)와 오늘이나 어제 카드를 더 쓸 수 있는지
  const cards = useMemo(() => collectCards((allRecords as any) || []), [allRecords]);
  const canWriteCard = useMemo(() => openCardDates((allRecords as any) || []).length > 0, [allRecords]);

  const recordsToList =
    viewMode === "all"
      ? sortedAllRecords
      : sortedAllRecords.filter((r) => practiceDay(r).slice(0, 7) === monthKey);

  // 통계: 이번 주는 일요일부터
  const today = kstToday();
  const weekStart = addDays(today, -new Date(`${today}T00:00:00Z`).getUTCDay());
  const getThisWeekCount = () =>
    (allRecords || []).filter((r) => practiceDay(r) >= weekStart).length;
  const getThisMonthCount = () =>
    (allRecords || []).filter((r) => practiceDay(r).slice(0, 7) === today.slice(0, 7)).length;

  // authStore에서 프로필 가져오기 (user.profile 사용)
  const userProfile = user?.profile;

  // 스토리 공유 배경용: 수련한 아사나 image_number 수집 후 셔플
  const backgroundAsanaImageNumbers = useMemo(() => {
    const set = new Set<string>();
    (allRecords || []).forEach((r: any) => {
      const asanas = r.asanas || [];
      asanas.forEach((a: any) => {
        const num = a && typeof a === "object" && a.image_number;
        if (num) set.add(String(num).padStart(3, "0"));
      });
    });
    const arr = Array.from(set);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }, [allRecords]);

  // 기록 관련 핸들러 함수들
  const handleRecordPress = (record: any) => {
    navigation.navigate("RecordDetail", { record });
  };

  const handleDateSelect = (year: number, month: number) => {
    setSelectedYear(year);
    setSelectedMonth(month);
    setViewMode("month");
  };

  const handleSelectAll = () => {
    setViewMode("all");
  };

  const handleDateTextPress = () => {
    setDatePickerVisible(true);
  };

  useFocusEffect(
    useCallback(() => {
      if (isAuthenticated && user?.id) {
        queryClient.invalidateQueries({ queryKey: ["profileStats"] });
        queryClient.invalidateQueries({ queryKey: ["allRecords"] });
        queryClient.invalidateQueries({ queryKey: ["todayRecords"] });
        queryClient.invalidateQueries({ queryKey: ["recentRecords"] });
        refetch();
      }
    }, [isAuthenticated, user?.id, refetch, queryClient]),
  );

  // 로딩 중이거나 인증되지 않은 경우 빈 화면 표시
  if (loading || !isAuthenticated) {
    return (
      <View style={styles.container}>{/* 빈 화면 - 배경색만 표시 */}</View>
    );
  }

  return (
    <View style={styles.container}>
      {/* 헤더 - 우측 액션만. 스크롤하면 상태바 영역까지 위로 사라진다 (hilly_rn 과 같음) */}
      <CollapsingTop collapsing={collapsing}>
      <View style={styles.header}>
        {/* 새로 쓰기: 카드 또는 기록 */}
        <AddRecordMenu
          canWriteCard={canWriteCard}
          onPick={(mode) => navigation.navigate("NewRecord", { mode })}
        />
        <View style={{ flex: 1 }} />
        <View style={styles.headerButtons}>
          <NotificationBell />
          <TouchableOpacity
            style={styles.settingsButton}
            onPress={() => navigation.navigate("Settings")}
            accessibilityLabel="설정"
          >
            <Ionicons name="settings-outline" size={23} color={COLORS.text} />
          </TouchableOpacity>
        </View>
      </View>
      </CollapsingTop>

      <Reanimated.ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        onScroll={collapsing.onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[styles.scrollContent, { paddingTop: collapsing.topH }]}
      >
        {/* 인스타그램 스타일 프로필 카드 */}
        <View style={styles.igHero}>
          <TouchableOpacity
            onPress={() => navigation.navigate("ProfileInfo")}
            activeOpacity={0.85}
          >
            {userProfile?.avatar_url ? (
              <Image
                source={{ uri: userProfile.avatar_url }}
                style={styles.igAvatar}
              />
            ) : (
              <View style={[styles.igAvatar, styles.igAvatarPlaceholder]}>
                <Text style={styles.igAvatarText}>
                  {userProfile?.name
                    ? userProfile.name.charAt(0).toUpperCase()
                    : "U"}
                </Text>
              </View>
            )}
          </TouchableOpacity>
          <View style={styles.igStats}>
            <View style={styles.igStatItem}>
              <Text style={styles.igStatNumber}>{cards.length}</Text>
              <Text style={styles.igStatLabel}>모은 카드</Text>
            </View>
            <View style={styles.igStatItem}>
              <Text style={styles.igStatNumber}>{getThisWeekCount()}</Text>
              <Text style={styles.igStatLabel}>이번 주</Text>
            </View>
            <View style={styles.igStatItem}>
              <Text style={styles.igStatNumber}>{getThisMonthCount()}</Text>
              <Text style={styles.igStatLabel}>이번 달</Text>
            </View>
          </View>
        </View>

        {/* 소개 */}
        <View style={styles.igBioSection}>
          {/* 닉네임과, 그 옆에 연결된 요가원 (누르면 전환, ⓘ 는 요가원 소개) */}
          <View style={styles.nameRow}>
            <Text style={styles.igDisplayName} numberOfLines={1}>
              {userProfile?.name || "사용자"}
            </Text>
            <MyStudioCard />
          </View>
          {userProfile?.bio ? (
            <Text style={styles.igBio}>{userProfile.bio}</Text>
          ) : (
            <Text style={styles.igBioPlaceholder}>
              한 줄 소개를 적어보세요.
            </Text>
          )}
        </View>

        {/* 액션 행 */}
        <View style={styles.igActionsRow}>
          <TouchableOpacity
            style={styles.igActionBtn}
            onPress={() => navigation.navigate("ProfileInfo")}
            activeOpacity={0.85}
          >
            <Text style={styles.igActionText}>프로필 수정</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.igActionBtn}
            onPress={() => navigation.navigate("YogaAiAssistant")}
            activeOpacity={0.85}
          >
            <Ionicons name="sparkles-outline" size={14} color={COLORS.accent} />
            <Text style={styles.igActionText}>AI 상담</Text>
          </TouchableOpacity>
        </View>

        {/* 카드 모으기 진행 */}
        <CardProgress count={cards.length} />

        {/* 수련 기록 리스트 섹션 */}
        <View style={styles.recordsSection}>
          {/* 탭: 모은 카드 / 기록 목록. 오른쪽에 (목록일 때) 기간 고르기와 공유 */}
          <View style={styles.wallTabs}>
            {(
              [
                { key: "cards", label: "카드", count: cards.length },
                { key: "list", label: "기록", count: allRecords?.length || 0 },
              ] as const
            ).map((t) => (
              <TouchableOpacity
                key={t.key}
                onPress={() => setWallMode(t.key)}
                activeOpacity={0.7}
                style={styles.wallTab}
              >
                <View style={styles.wallTabLabelRow}>
                  <Text style={[styles.wallTabText, wallMode === t.key && styles.wallTabTextActive]}>
                    {t.label}
                  </Text>
                  {t.count > 0 ? <Text style={styles.wallTabCount}>{t.count}</Text> : null}
                </View>
                <View style={[styles.wallTabUnderline, wallMode === t.key && styles.wallTabUnderlineActive]} />
              </TouchableOpacity>
            ))}
            <View style={{ flex: 1 }} />
            {wallMode === "list" ? (
              <TouchableOpacity
                onPress={handleDateTextPress}
                style={styles.periodBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                activeOpacity={0.7}
              >
                <Text style={styles.periodText}>
                  {viewMode === "all" ? "전체 기간" : `${selectedYear}년 ${selectedMonth}월`}
                </Text>
                <Ionicons name="chevron-down" size={13} color={COLORS.textSecondary} />
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              onPress={() => setStoryShareVisible(true)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={styles.wallShare}
              activeOpacity={0.7}
              accessibilityLabel="공유"
            >
              <Ionicons name="share-social-outline" size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          {isLoading ? (
            <View style={styles.emptyRecordsContainer}>
              <LoadingDots />
            </View>
          ) : recordsToList.length === 0 ? (
            <View style={styles.emptyRecordsContainer}>
              <Text style={styles.emptyRecordsText}>
                {viewMode === "all"
                  ? "아직 수련 기록이 없습니다."
                  : `${selectedYear}년 ${selectedMonth}월에는 수련 기록이 없습니다.`}
              </Text>
            </View>
          ) : wallMode === "cards" ? (
            cards.length === 0 ? (
              <View style={styles.emptyRecordsContainer}>
                <Text style={styles.emptyRecordsText}>
                  아직 모은 카드가 없어요.{"\n"}왼쪽 위 + 에서 카드를 골라 글을 써 보세요.
                </Text>
              </View>
            ) : (
              <CardWall
                cards={cards}
                onPress={(c) => handleRecordPress(c.records[0])}
              />
            )
          ) : (
            <View style={styles.recordsList}>
              {recordsToList.map((record) => (
                <Fragment key={record.id}>
                  <SimpleRecordCard
                    record={record}
                    onPress={handleRecordPress}
                  />
                </Fragment>
              ))}
            </View>
          )}
        </View>

        {/* 하단 여백 */}
        <View style={styles.bottomSpacer} />
      </Reanimated.ScrollView>

      <DatePickerModal
        visible={datePickerVisible}
        onClose={() => setDatePickerVisible(false)}
        currentYear={selectedYear}
        currentMonth={selectedMonth}
        onDateSelect={handleDateSelect}
        onSelectAll={handleSelectAll}
      />

      <StoryShareModal
        visible={storyShareVisible}
        onClose={() => setStoryShareVisible(false)}
        mode="stats"
        stats={{
          totalCount: allRecords?.length || 0,
          weekCount: getThisWeekCount(),
          monthCount: getThisMonthCount(),
          userName: userProfile?.name || undefined,
          backgroundAsanaImageNumbers,
        }}
      />

    </View>
  );
}

const styles = StyleSheet.create({
  nameRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  wallTabs: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: SPACING.xl,
    marginBottom: SPACING.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  wallTab: { alignItems: "center" },
  wallTabLabelRow: { flexDirection: "row", alignItems: "baseline", gap: 5, paddingBottom: 10 },
  wallTabText: { color: COLORS.textMuted, fontSize: 17, fontFamily: FONT.sans },
  wallTabTextActive: { color: COLORS.text, fontFamily: FONT.sansBold },
  wallTabCount: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONT.sans },
  wallTabUnderline: { height: 2, alignSelf: "stretch", borderRadius: 1, backgroundColor: "transparent" },
  wallTabUnderlineActive: { backgroundColor: COLORS.text },
  periodBtn: { flexDirection: "row", alignItems: "center", gap: 3, paddingBottom: 12 },
  periodText: { color: COLORS.textSecondary, fontSize: 13, fontFamily: FONT.sans },
  wallShare: { paddingBottom: 12, marginLeft: -8 },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  fab: {
    position: "absolute",
    right: SPACING.lg,
    bottom: TAB_BAR_HEIGHT + SPACING.md,
  },
  userName: {
    fontSize: 24,
    fontFamily: FONT.sansBold,
    color: COLORS.text,
  },
  title: {
    fontSize: 32,
    fontFamily: FONT.sansBold,
    color: COLORS.text,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    paddingHorizontal: SPACING.gutter,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.lg,
  },
  headerButtons: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  profileButton: {
    padding: 4,
  },
  profileImage: {
    width: 28,
    height: 28,
    borderRadius: 18,
  },
  profileImagePlaceholder: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  profileImageText: {
    fontSize: 16,
    fontFamily: FONT.sansBold,
    color: "white",
  },
  settingsButton: {
    width: 36,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    flex: 1,
    paddingHorizontal: SPACING.gutter,
    paddingBottom: 100, // 탭바 높이 + 여백
  },
  profileSection: {
    alignItems: "center",
    marginBottom: 40,
    paddingVertical: 20,
  },
  avatarContainer: {
    marginBottom: 16,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: COLORS.primary,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 4.65,
    elevation: 8,
  },
  avatarText: {
    fontSize: 40,
    fontFamily: FONT.sansBold,
    color: "white",
  },
  avatarImage: {
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  nickname: {
    fontSize: 28,
    fontFamily: FONT.sansBold,
    color: COLORS.text,
    marginBottom: 8,
  },
  phoneNumber: {
    fontSize: 16,
    fontFamily: FONT.sansRegular,
    color: COLORS.textSecondary,
  },
  igHero: {
    flexDirection: "row",
    alignItems: "center",
    gap: 24,
    paddingHorizontal: SPACING.gutter,
    paddingTop: 8,
    paddingBottom: 16,
  },
  igAvatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
  },
  igAvatarPlaceholder: {
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  igAvatarText: {
    color: "#fff",
    fontSize: 32,
    fontFamily: FONT.sansBold,
  },
  igStats: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "space-around",
  },
  igStatItem: { alignItems: "center" },
  igStatNumber: {
    color: COLORS.text,
    fontSize: 18,
    fontFamily: FONT.sansBold,
  },
  igStatLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontFamily: FONT.sansRegular,
    marginTop: 2,
  },
  igBioSection: {
    paddingHorizontal: SPACING.gutter,
    paddingBottom: 12,
    gap: 4,
  },
  igDisplayName: {
    color: COLORS.text,
    fontSize: 15,
    fontFamily: FONT.sansBold,
  },
  igBio: {
    color: COLORS.text,
    fontSize: 13,
    fontFamily: FONT.sansRegular,
    lineHeight: 18,
  },
  igBioPlaceholder: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontFamily: FONT.sansRegular,
    fontStyle: "italic",
  },
  igActionsRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: SPACING.gutter,
    paddingBottom: 20,
  },
  igActionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  igActionText: {
    color: COLORS.text,
    fontSize: 13,
    fontFamily: FONT.sansSemiBold,
  },
  statsSection: {
    marginTop: 0,
    paddingHorizontal: SPACING.gutter,
  },
  statsGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  statNumber: {
    fontSize: 24,
    fontFamily: FONT.sansBold,
    color: COLORS.accent,
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    fontFamily: FONT.sansRegular,
    color: COLORS.textSecondary,
    textAlign: "center",
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  storyShareButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  storyShareButtonText: {
    fontSize: 14,
    fontFamily: FONT.sansSemiBold,
    color: COLORS.accent,
  },
  shareIconBtn: {
    padding: 4,
  },
  dateTitleContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  // 스켈레톤 스타일
  skeletonAvatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: COLORS.surface,
    opacity: 0.6,
  },
  skeletonInfo: {
    flex: 1,
    marginLeft: 16,
    gap: 8,
  },
  skeletonText: {
    height: 16,
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    opacity: 0.6,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: TAB_BAR_HEIGHT + 96,
  },
  sectionTitle: {
    fontSize: 20,
    fontFamily: FONT.sansSemiBold,
    color: COLORS.text,
  },
  recordsSection: {
    marginTop: 24,
    paddingHorizontal: SPACING.gutter,
  },
  emptyRecordsContainer: {
    padding: 20,
    alignItems: "center",
  },
  emptyRecordsText: {
    fontSize: 16,
    fontFamily: FONT.sansRegular,
    color: COLORS.textSecondary,
    textAlign: "center",
  },
  recordsList: {
    gap: 12,
  },
  bottomSpacer: {
    height: 40,
  },
  logoutSection: {
    paddingHorizontal: SPACING.gutter,
    paddingVertical: 20,
  },
  logoutButton: {
    backgroundColor: COLORS.error,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    gap: 8,
  },
  logoutButtonText: {
    color: "white",
    fontSize: 16,
    fontFamily: FONT.sansSemiBold,
  },
});
