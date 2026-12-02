import { useNavigation } from "@react-navigation/native";
import { useKeepAwake } from "expo-keep-awake";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { SafeAreaView } from "react-native-safe-area-context";
import { DetailHeader } from "../../components/ui/DetailHeader";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { useAuth } from "../../hooks/useAuth";
import { usePivotStudios } from "../../hooks/usePivotStudios";
import { CHECKIN_QR_PREFIX, checkinApi, kstToday } from "../../lib/api/checkin";
import { teacherApi } from "../../lib/api/teacher";
import { FONT } from "../../constants/Typography";

const ROTATE_MS = 30_000; // 30초마다 새 QR (서버에서 90초 동안 유효)
const POLL_MS = 8_000; // 오늘 출석 목록 새로고침

// 출석 QR — 태블릿이나 휴대폰에 띄워 두면 수련생이 앱의 [QR 출석]으로 찍는다.
// QR 은 30초마다 바뀌어 사진으로 찍어 가도 금방 쓸 수 없다.
export default function TeacherCheckinQrScreen() {
  useKeepAwake();
  const navigation = useNavigation();
  const { user } = useAuth();
  const { activeStudio } = usePivotStudios();
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [left, setLeft] = useState(ROTATE_MS / 1000);
  const [names, setNames] = useState<{ id: string; name: string; qr: boolean }[]>([]);
  const nameMap = useRef<Map<string, string>>(new Map());

  // 지금 떠 있는 QR 이 서버에서 만료되는 시각
  const expiresAt = useRef(0);

  const issue = useCallback(async () => {
    if (!activeStudio?.id) return;
    try {
      const t = await checkinApi.issueToken(activeStudio.id);
      expiresAt.current = new Date(t.expires_at).getTime();
      setToken(t.token);
      setError(null);
    } catch (e: any) {
      // 새 QR 을 못 받았다. 떠 있는 QR 이 이미 만료됐으면 지운다(찍어도 "QR이 바뀌었어요"만 나온다).
      if (Date.now() >= expiresAt.current) setToken(null);
      setError("새 QR을 받지 못했어요. 연결 상태를 확인해 주세요.");
    }
    setLeft(ROTATE_MS / 1000);
  }, [activeStudio?.id]);

  const refreshList = useCallback(async () => {
    if (!activeStudio?.id || !user?.id) return;
    try {
      if (nameMap.current.size === 0) {
        const list = await teacherApi.listMyStudents(user.id, activeStudio.id);
        nameMap.current = new Map(list.map((s) => [s.id, s.name]));
      }
      const rows = await checkinApi.listStudioAttendance(activeStudio.id, kstToday());
      const missing = rows.some((r) => !nameMap.current.has(r.student_id));
      if (missing) {
        const list = await teacherApi.listMyStudents(user.id, activeStudio.id);
        nameMap.current = new Map(list.map((s) => [s.id, s.name]));
      }
      setNames(
        rows
          .slice()
          .reverse()
          .map((r) => ({ id: r.id, name: nameMap.current.get(r.student_id) ?? "수련생", qr: r.source === "student_qr" })),
      );
    } catch {
      // 목록은 부가 정보라 실패해도 QR 은 계속 보여 준다
    }
  }, [activeStudio?.id, user?.id]);

  useEffect(() => {
    issue();
    refreshList();
    const rot = setInterval(issue, ROTATE_MS);
    const poll = setInterval(refreshList, POLL_MS);
    const tick = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => {
      clearInterval(rot);
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [issue, refreshList]);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <DetailHeader title="출석 QR" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.studio}>{activeStudio?.name ?? "요가원"}</Text>
        <Text style={styles.guide}>수련생은 앱 [수련] 탭의 [QR 출석]을 눌러 찍어 주세요.</Text>

        <View style={styles.qrBox}>
          {token ? (
            <QRCode value={`${CHECKIN_QR_PREFIX}${token}`} size={240} backgroundColor="#FFFFFF" color="#000000" />
          ) : (
            <View style={styles.qrPlaceholder}>
              {error ? <Text style={styles.error}>{error}</Text> : <ActivityIndicator color={COLORS.primary} />}
            </View>
          )}
        </View>
        {error && token ? <Text style={[styles.error, { marginTop: SPACING.sm }]}>{error}</Text> : null}
        <Text style={styles.timer}>
          {error ? `${left}초 뒤 다시 시도해요` : `${left}초 뒤 새 QR로 바뀌어요`}
        </Text>

        <View style={styles.listCard}>
          <Text style={styles.listTitle}>오늘 출석 {names.length}명</Text>
          {names.length === 0 ? (
            <Text style={styles.muted}>아직 출석한 사람이 없어요.</Text>
          ) : (
            names.slice(0, 12).map((n) => (
              <Text key={n.id} style={styles.name}>
                {n.name}
                <Text style={styles.muted}>{n.qr ? "  QR" : "  선생님"}</Text>
              </Text>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  body: { alignItems: "center", padding: SPACING.lg, paddingBottom: SPACING.xxl },
  studio: { color: COLORS.text, fontSize: 22, fontFamily: FONT.sansBold, marginTop: SPACING.md },
  guide: { color: COLORS.textSecondary, fontSize: 14, fontFamily: FONT.sansRegular, marginTop: SPACING.sm, textAlign: "center" },
  qrBox: {
    marginTop: SPACING.xl,
    padding: SPACING.lg,
    backgroundColor: "#FFFFFF",
    borderRadius: RADIUS.lg,
  },
  qrPlaceholder: { width: 240, height: 240, alignItems: "center", justifyContent: "center" },
  timer: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONT.sansRegular, marginTop: SPACING.md },
  error: { color: COLORS.error, fontSize: 13, fontFamily: FONT.sansRegular, textAlign: "center" },
  listCard: {
    alignSelf: "stretch",
    marginTop: SPACING.xl,
    padding: SPACING.lg,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  listTitle: { color: COLORS.text, fontSize: 15, fontFamily: FONT.sansBold, marginBottom: SPACING.sm },
  name: { color: COLORS.text, fontSize: 14, fontFamily: FONT.sansRegular, paddingVertical: 3 },
  muted: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONT.sansRegular },
});
