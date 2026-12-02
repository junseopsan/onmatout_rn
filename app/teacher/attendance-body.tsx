import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { StudentRow } from "../../components/teacher/StudentRow";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/ListSkeleton";
import { SearchBar } from "../../components/ui/SearchBar";
import { SectionLabel } from "../../components/ui/SectionLabel";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { useNotification } from "../../contexts/NotificationContext";
import { useAuth } from "../../hooks/useAuth";
import { usePivotStudios } from "../../hooks/usePivotStudios";
import { checkinApi, kstToday, type StudioAttendanceRow } from "../../lib/api/checkin";
import { teacherApi, type StudentProfileWithSummary } from "../../lib/api/teacher";
import { haptics } from "../../lib/haptics";
import { RootStackParamList } from "../../navigation/types";
import { addDays } from "../../lib/utils/date";
import { FONT } from "../../constants/Typography";

type Nav = NativeStackNavigationProp<RootStackParamList>;

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
function shiftDate(date: string, days: number) {
  return addDays(date, days);
}
function dateLabel(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${WEEK[d.getUTCDay()]})`;
}
function passText(s: StudentProfileWithSummary) {
  const m = s.active_membership;
  if (!m) return "수련권 없음";
  if (m.type === "count") return `${(m.total_count ?? 0) - (m.used_count ?? 0)}회 남음`;
  return `${m.end_date.slice(5).replace("-", ".")}까지`;
}

// 내 요가원 [출석] — 수업 없이 그날 온 수련생을 눌러 출석 처리한다.
// 수련생은 [출석 QR] 화면의 바뀌는 QR을 앱으로 찍어 스스로 출석할 수도 있다.
export function AttendanceBody() {
  const navigation = useNavigation<Nav>();
  const { user } = useAuth();
  const { activeStudio } = usePivotStudios();
  const { showSnackbar } = useNotification();
  const [date, setDate] = useState(kstToday());
  const [students, setStudents] = useState<StudentProfileWithSummary[]>([]);
  const [rows, setRows] = useState<StudioAttendanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [loadError, setLoadError] = useState(false);
  const isToday = date === kstToday();
  // 날짜를 빠르게 넘기면 늦게 도착한 이전 날짜 응답이 화면을 덮을 수 있다. 가장 최근 요청만 반영한다.
  const loadSeq = useRef(0);
  // 두 번 빠르게 눌러도 요청이 한 번만 나가게 (state 는 다음 렌더에야 바뀐다)
  const busyRef = useRef(false);

  const load = useCallback(async () => {
    if (!user?.id || !activeStudio?.id) {
      setLoading(false);
      return;
    }
    const seq = ++loadSeq.current;
    try {
      const [list, att] = await Promise.all([
        teacherApi.listMyStudents(user.id, activeStudio.id),
        checkinApi.listStudioAttendance(activeStudio.id, date),
      ]);
      if (seq !== loadSeq.current) return;
      setStudents(list);
      setRows(att);
      setLoadError(false);
    } catch (e) {
      if (seq !== loadSeq.current) return;
      console.warn("[AttendanceBody] load failed", e);
      setLoadError(true);
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, [user?.id, activeStudio?.id, date]);

  // 날짜를 바꾸면 이전 날짜의 출석 표시는 바로 지운다 (새 응답이 오기 전에 잘못 누르지 않게)
  const changeDate = (next: string) => {
    if (next === date) return;
    setRows([]);
    setDate(next);
  };

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const byStudent = useMemo(() => new Map(rows.map((r) => [r.student_id, r])), [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = students.filter((s) => s.status !== "archived");
    if (!q) return base;
    return base.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.phone ?? "").replace(/\s|-/g, "").includes(q.replace(/\s|-/g, "")),
    );
  }, [students, query]);

  const present = filtered.filter((s) => byStudent.has(s.id));
  const absent = filtered.filter((s) => !byStudent.has(s.id));

  const checkIn = async (s: StudentProfileWithSummary) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusyId(s.id);
    try {
      const r = await checkinApi.teacherCheckIn(s.id, date);
      haptics.success();
      if (r.status === "already") showSnackbar(`${s.name} 님은 이미 출석했어요`, "info");
      else if (r.membership_type === "count" && r.remaining != null)
        showSnackbar(`${s.name} 님 출석, ${r.remaining}회 남았어요`, r.remaining <= 1 ? "warning" : "success");
      else if (!r.membership_type) showSnackbar(`${s.name} 님 출석 (쓸 수 있는 수련권이 없어 차감하지 않았어요)`, "warning");
      else showSnackbar(`${s.name} 님 출석했어요`, "success");
      await load();
    } catch (e: any) {
      haptics.error();
      showSnackbar(e?.message ?? "출석 처리를 하지 못했어요", "error");
    } finally {
      busyRef.current = false;
      setBusyId(null);
    }
  };

  const undo = (s: StudentProfileWithSummary) => {
    Alert.alert("출석 취소", `${s.name} 님의 ${dateLabel(date)} 출석을 취소할까요?\n차감한 횟수도 되돌려요.`, [
      { text: "닫기", style: "cancel" },
      {
        text: "출석 취소",
        style: "destructive",
        onPress: async () => {
          if (busyRef.current) return;
          busyRef.current = true;
          setBusyId(s.id);
          try {
            await checkinApi.teacherUndoCheckIn(s.id, date);
            showSnackbar(`${s.name} 님 출석을 취소했어요`, "success");
            await load();
          } catch (e: any) {
            showSnackbar(e?.message ?? "취소하지 못했어요", "error");
          } finally {
            busyRef.current = false;
            setBusyId(null);
          }
        },
      },
    ]);
  };

  const row = (s: StudentProfileWithSummary) => {
    const att = byStudent.get(s.id);
    return (
      <StudentRow
        key={s.id}
        student={s}
        noActivePass={s.status === "active" && !s.active_membership}
        onPress={() => (busyId ? null : att ? undo(s) : checkIn(s))}
        rightSlot={
          <View style={styles.right}>
            <Text style={styles.passText}>{passText(s)}</Text>
            {att ? (
              <View style={styles.doneBadge}>
                <Ionicons name="checkmark" size={14} color={COLORS.white} />
                <Text style={styles.doneText}>{att.source === "student_qr" ? "QR" : "출석"}</Text>
              </View>
            ) : (
              <View style={styles.checkBtn}>
                <Text style={styles.checkBtnText}>{busyId === s.id ? "..." : "출석"}</Text>
              </View>
            )}
          </View>
        }
      />
    );
  };

  if (!activeStudio) {
    return <EmptyState icon="🏠" title="요가원을 먼저 선택해 주세요" description="위에서 요가원을 고르면 출석을 관리할 수 있어요." />;
  }

  return (
    <View style={styles.fill}>
      <View style={styles.dateBar}>
        <TouchableOpacity onPress={() => changeDate(shiftDate(date, -1))} hitSlop={10} style={styles.arrow}>
          <Ionicons name="chevron-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => changeDate(kstToday())} activeOpacity={0.7}>
          <Text style={styles.dateText}>
            {dateLabel(date)}
            {isToday ? "  오늘" : ""}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => changeDate(shiftDate(date, 1))}
          hitSlop={10}
          style={styles.arrow}
          disabled={isToday}
        >
          <Ionicons name="chevron-forward" size={20} color={isToday ? COLORS.textMuted : COLORS.text} />
        </TouchableOpacity>
      </View>

      <View style={styles.summary}>
        <Text style={styles.summaryText}>
          출석 <Text style={styles.summaryNum}>{present.length}</Text>명
        </Text>
        {isToday ? (
          <Button
            title="출석 QR 띄우기"
            size="small"
            shape="pill"
            onPress={() => navigation.navigate("TeacherCheckinQr")}
            prefix={<Ionicons name="qr-code-outline" size={16} color={COLORS.white} />}
          />
        ) : null}
      </View>

      {students.length > 0 ? (
        <View style={styles.searchWrap}>
          <SearchBar value={query} onChangeText={setQuery} placeholder="이름 또는 전화번호로 검색" />
        </View>
      ) : null}

      {loading ? (
        <ListSkeleton count={5} rowHeight={72} />
      ) : loadError && students.length === 0 ? (
        <EmptyState
          icon="⚠️"
          title="불러오지 못했어요"
          description="연결 상태를 확인하고 다시 시도해 주세요."
          action={{ label: "다시 시도", onPress: onRefresh }}
        />
      ) : students.length === 0 ? (
        <EmptyState
          icon="📒"
          title="아직 수련생이 없어요"
          description="초대 링크나 QR로 수련생을 먼저 연결해 주세요."
          action={{ label: "초대하기", onPress: () => navigation.navigate("TeacherStudioInvite") }}
        />
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />}
        >
          {present.length > 0 ? (
            <>
              <SectionLabel>출석함 ({present.length})</SectionLabel>
              {present.map(row)}
            </>
          ) : null}
          <View style={{ marginTop: present.length > 0 ? SPACING.xl : 0 }}>
            <SectionLabel>아직 안 옴 ({absent.length})</SectionLabel>
            {absent.length === 0 ? (
              <Text style={styles.muted}>
                {query.trim() ? (present.length === 0 ? "검색 결과가 없어요." : "") : "모두 출석했어요."}
              </Text>
            ) : (
              absent.map(row)
            )}
          </View>
          <Text style={styles.hint}>이름을 누르면 출석, 출석한 사람을 다시 누르면 취소돼요.</Text>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  dateBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.gutter,
    marginBottom: SPACING.sm,
  },
  arrow: { padding: 4 },
  dateText: { color: COLORS.text, fontSize: 16, fontFamily: FONT.sansBold },
  summary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.gutter,
    marginBottom: SPACING.md,
  },
  summaryText: { color: COLORS.textSecondary, fontSize: 14, fontFamily: FONT.sansRegular },
  summaryNum: { color: COLORS.primary, fontFamily: FONT.sansBold, fontSize: 18 },
  searchWrap: { paddingHorizontal: SPACING.gutter, marginBottom: SPACING.md },
  list: { paddingHorizontal: SPACING.gutter, paddingBottom: SPACING.xxl },
  right: { alignItems: "flex-end", gap: 4 },
  passText: { color: COLORS.textMuted, fontSize: 11, fontFamily: FONT.sansRegular },
  doneBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    backgroundColor: COLORS.success,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  doneText: { color: COLORS.white, fontSize: 12, fontFamily: FONT.sansBold },
  checkBtn: {
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  checkBtnText: { color: COLORS.primary, fontSize: 12, fontFamily: FONT.sansBold },
  muted: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONT.sansRegular, paddingVertical: SPACING.sm },
  hint: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONT.sansRegular, marginTop: SPACING.lg, textAlign: "center" },
});
