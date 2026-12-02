import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useRef, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { useStudentStudios } from "../../hooks/useStudentStudios";
import { checkinApi, kstToday } from "../../lib/api/checkin";
import { studentBookingApi, type MyMembershipInfo } from "../../lib/api/studentBooking";
import { RootStackParamList } from "../../navigation/types";
import { ConnectTeacherSheet } from "./ConnectTeacherSheet";
import { StudentStudioSwitcher } from "./StudentStudioSwitcher";
import { FONT } from "../../constants/Typography";

type Nav = NativeStackNavigationProp<RootStackParamList>;

function passText(m: MyMembershipInfo | undefined) {
  if (!m) return { text: "수련권 없음", low: false };
  if (m.type === "count") {
    const left = (m.total_count ?? 0) - (m.used_count ?? 0);
    return { text: `${left}회 남음`, low: left <= 1 };
  }
  return { text: m.end_date ? `${m.end_date.slice(5).replace("-", ".")}까지` : "기간권", low: false };
}

// 수련 탭 맨 위 한 줄 — 요가원, 남은 횟수, [QR 출석].
// 출석한 날은 수련 기록에 자동으로 남으므로 출석 날짜 목록은 따로 보여 주지 않는다.
export function MyStudioCard() {
  const navigation = useNavigation<Nav>();
  const { activeMembership, memberships, loaded, reloadMemberships } = useStudentStudios();
  const [pass, setPass] = useState<MyMembershipInfo | undefined>(undefined);
  const [checkedToday, setCheckedToday] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);
  const loadedFor = useRef<string | null>(null);

  const profileId = activeMembership?.studentProfileId ?? null;

  useFocusEffect(
    useCallback(() => {
      reloadMemberships();
      if (!profileId) return;
      let alive = true;
      // 요가원을 바꿨으면 이전 요가원의 값이 잠깐 보이지 않게 비운다
      if (loadedFor.current !== profileId) {
        loadedFor.current = profileId;
        setPass(undefined);
        setCheckedToday(false);
      }
      Promise.all([studentBookingApi.listActiveMemberships(profileId), checkinApi.listMyAttendance(profileId, 1)])
        .then(([passes, recent]) => {
          if (!alive) return;
          // 서버의 출석 차감과 같은 순서: 기한이 남아 있는 것 중, 남은 횟수가 있는 횟수권 먼저, 없으면 기간권.
          const today = kstToday();
          const live = passes.filter((p) => !p.end_date || p.end_date >= today);
          const countLeft = live.find(
            (p) => p.type === "count" && (p.used_count ?? 0) < (p.total_count ?? 0),
          );
          setPass(countLeft ?? live.find((p) => p.type !== "count") ?? live[0]);
          setCheckedToday(recent[0]?.attendance_date === kstToday());
        })
        .catch((e) => console.warn("[MyStudioCard] load failed", e));
      return () => {
        alive = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [profileId]),
  );

  if (!loaded) return null;

  if (memberships.length === 0) {
    return (
      <>
        <TouchableOpacity style={[styles.row, styles.rowMuted]} onPress={() => setConnectOpen(true)} activeOpacity={0.7}>
          <Ionicons name="business-outline" size={16} color={COLORS.textSecondary} />
          <Text style={styles.connectText}>요가원과 연결하면 QR로 출석할 수 있어요</Text>
          <Ionicons name="chevron-forward" size={14} color={COLORS.textMuted} />
        </TouchableOpacity>
        <ConnectTeacherSheet visible={connectOpen} onClose={() => setConnectOpen(false)} />
      </>
    );
  }

  const p = passText(pass);

  return (
    <View style={styles.row}>
      <View style={styles.left}>
        <View style={{ flexShrink: 1 }}>
          <StudentStudioSwitcher />
        </View>
        <Text style={[styles.pass, p.low && { color: COLORS.warning }]} numberOfLines={1}>
          {p.text}
        </Text>
      </View>
      <TouchableOpacity
        style={[styles.qrBtn, checkedToday && styles.qrBtnDone]}
        onPress={() => navigation.navigate("StudentCheckinScan")}
        activeOpacity={0.85}
        accessibilityLabel="QR 출석"
      >
        <Ionicons
          name={checkedToday ? "checkmark-circle" : "qr-code-outline"}
          size={15}
          color={checkedToday ? COLORS.primary : COLORS.white}
        />
        <Text style={[styles.qrText, checkedToday && { color: COLORS.primary }]}>
          {checkedToday ? "출석함" : "QR 출석"}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    marginHorizontal: SPACING.gutter,
    marginBottom: SPACING.lg,
    paddingVertical: SPACING.sm,
    paddingLeft: SPACING.md,
    paddingRight: SPACING.sm,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowMuted: { paddingVertical: SPACING.md },
  connectText: { flex: 1, color: COLORS.textSecondary, fontSize: 13, fontFamily: FONT.sansRegular },
  left: { flex: 1, flexDirection: "row", alignItems: "center", gap: SPACING.sm, minWidth: 0 },
  pass: { color: COLORS.text, fontSize: 14, fontFamily: FONT.sansBold, flexShrink: 0 },
  qrBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primary,
  },
  qrBtnDone: { backgroundColor: "transparent", borderWidth: 1, borderColor: COLORS.primary },
  qrText: { color: COLORS.white, fontSize: 13, fontFamily: FONT.sansBold },
});
