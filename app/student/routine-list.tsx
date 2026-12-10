import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useState } from "react";
import {
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Reanimated from "react-native-reanimated";
import { TAB_BAR_HEIGHT } from "../../components/navigation/OnmatoutTabBar";
import { CollapsingTop } from "../../components/ui/CollapsingTop";
import { useCollapsingTop } from "../../hooks/useCollapsingTop";
import { RoutineCard } from "../../components/routine/RoutineCard";
import { AlertDialog } from "../../components/ui/AlertDialog";
import { EmptyState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/ListSkeleton";
import { COLORS } from "../../constants/Colors";
import { SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { useAuth } from "../../hooks/useAuth";
import {
  studentRoutinesApi,
  type RoutineSummary,
} from "../../lib/api/routines-student";
import { haptics } from "../../lib/haptics";
import { RootStackParamList } from "../../navigation/types";
import { teacherApi } from "../../lib/api/teacher";

type Nav = NativeStackNavigationProp<RootStackParamList>;

type Tab = "shared" | "discover" | "drafts";

export default function StudentRoutineListScreen() {
  const navigation = useNavigation<Nav>();
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("discover");
  const collapsing = useCollapsingTop(true);
  const [shared, setShared] = useState<RoutineSummary[]>([]);
  const [discover, setDiscover] = useState<RoutineSummary[]>([]);
  // 만들다 임시저장한 내 시퀀스. 있을 때만 탭이 보인다.
  const [drafts, setDrafts] = useState<RoutineSummary[]>([]);
  const [loadingShared, setLoadingShared] = useState(true);
  const [loadingDiscover, setLoadingDiscover] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, d, mine] = await Promise.all([
        studentRoutinesApi.listSharedRoutines(user?.id),
        studentRoutinesApi.listPublicRoutines(user?.id),
        user?.id ? teacherApi.listMyRoutines(user.id).catch(() => []) : Promise.resolve([]),
      ]);
      setShared(s);
      setDiscover(d);
      const myDrafts = (mine as any[])
        .filter((r) => r.is_draft)
        .map((r) => ({ ...r, item_count: r.routine_items?.[0]?.count ?? 0 }) as RoutineSummary);
      setDrafts(myDrafts);
      if (myDrafts.length === 0) setTab((t) => (t === "drafts" ? "shared" : t));
    } catch (e) {
      console.warn("[StudentRoutineList] failed", e);
    } finally {
      setLoadingShared(false);
      setLoadingDiscover(false);
    }
  }, [user?.id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const isLoading = tab === "shared" ? loadingShared : loadingDiscover;
  const data = tab === "shared" ? shared : tab === "drafts" ? drafts : discover;

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const handleCreate = useCallback(() => {
    if (!user?.id) {
      AlertDialog.login(
        () => navigation.navigate("Auth" as never),
        () => {},
      );
      return;
    }
    navigation.navigate("TeacherRoutineCreate", { origin: "student" });
  }, [user?.id, navigation]);

  return (
    <View style={styles.safe}>
      {/* 헤더와 탭 — 스크롤하면 상태바 영역까지 위로 사라진다 (hilly_rn 과 같음) */}
      <CollapsingTop collapsing={collapsing}>
      {/* 머리줄: 왼쪽 + 는 새 시퀀스 (수련 탭의 + 와 같은 자리) */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={handleCreate}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityLabel="새 시퀀스"
        >
          <Ionicons name="add" size={28} color={COLORS.text} />
        </TouchableOpacity>
      </View>
      <View style={styles.tabsRow}>
        <SegmentTab
          label="전체"
          active={tab === "discover"}
          onPress={() => {
            haptics.select();
            setTab("discover");
          }}
        />
        <SegmentTab
          label="내 시퀀스"
          count={shared.length}
          active={tab === "shared"}
          onPress={() => {
            haptics.select();
            setTab("shared");
          }}
        />
        {drafts.length > 0 ? (
          <SegmentTab
            label="임시저장"
            count={drafts.length}
            active={tab === "drafts"}
            onPress={() => {
              haptics.select();
              setTab("drafts");
            }}
          />
        ) : null}
      </View>
      </CollapsingTop>

      {isLoading ? (
        <View style={{ paddingTop: collapsing.topH }}>
          <ListSkeleton count={4} rowHeight={108} />
        </View>
      ) : data.length === 0 ? (
        <View style={{ flex: 1, paddingTop: collapsing.topH }}>
        {tab === "shared" ? (
          <EmptyState
            icon="📥"
            title="내 시퀀스가 없어요"
            description={
              "직접 시퀀스를 만들거나,\n선생님이 보내준 시퀀스가 여기에 모입니다."
            }
            action={{
              label: "새 시퀀스 만들기",
              onPress: handleCreate,
            }}
          />
        ) : (
          <EmptyState
            icon="🌱"
            title="아직 공개된 시퀀스가 없어요"
            description="다른 선생님과 요가인들이 곧 공유할 예정이에요."
          />
        )}
        </View>
      ) : (
        <Reanimated.ScrollView
          onScroll={collapsing.onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={[styles.list, { paddingTop: collapsing.topH }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={COLORS.accent}
            />
          }
        >
          {data.map((r) => (
            <RoutineCard
              key={r.id}
              routine={r}
              itemCount={r.item_count}
              currentUserId={user?.id}
              shared={tab === "shared" && r.teacher_id !== user?.id}
              creatorFallback="수련자"
              onToggleLike={studentRoutinesApi.toggleRoutineLike}
              onPress={() =>
                tab === "drafts"
                  ? navigation.navigate("TeacherRoutineCreate", {
                      routineId: r.id,
                      origin: "student",
                    })
                  : navigation.navigate("StudentRoutineDetail", { routineId: r.id })
              }
            />
          ))}
        </Reanimated.ScrollView>
      )}
    </View>
  );
}

function SegmentTab({
  label,
  count,
  active,
  onPress,
}: {
  label: string;
  count?: number;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={styles.segmentTab}>
      <View style={styles.segmentLabelRow}>
        <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{label}</Text>
        {count ? <Text style={styles.segmentCount}>{count}</Text> : null}
      </View>
      <View style={[styles.segmentUnderline, active && styles.segmentUnderlineActive]} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: SPACING.gutter,
    paddingTop: SPACING.sm,
    height: 36 + SPACING.sm,
  },
  addBtn: { width: 32, height: 36, alignItems: "flex-start", justifyContent: "center", marginLeft: -4 },
  tabsRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: SPACING.xl,
    paddingHorizontal: SPACING.gutter,
    paddingTop: SPACING.sm,
    marginBottom: SPACING.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  segmentTab: { alignItems: "center" },
  segmentLabelRow: { flexDirection: "row", alignItems: "baseline", gap: 5, paddingBottom: 10 },
  segmentText: { color: COLORS.textMuted, fontSize: 17, fontFamily: FONT.sans },
  segmentTextActive: { color: COLORS.text, fontFamily: FONT.sansBold },
  segmentCount: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONT.sans },
  segmentUnderline: { height: 2, alignSelf: "stretch", borderRadius: 1, backgroundColor: "transparent" },
  segmentUnderlineActive: { backgroundColor: COLORS.text },
  list: { paddingHorizontal: SPACING.gutter, paddingBottom: TAB_BAR_HEIGHT + 32 },
});
