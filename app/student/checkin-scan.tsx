import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { useQueryClient } from "@tanstack/react-query";
import { CameraView, useCameraPermissions } from "expo-camera";
import React, { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "../../components/ui/Button";
import { DetailHeader } from "../../components/ui/DetailHeader";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { checkinApi, parseCheckinQr, type CheckInResult } from "../../lib/api/checkin";
import { haptics } from "../../lib/haptics";
import { FONT } from "../../constants/Typography";

type View_ = { kind: "scan" } | { kind: "busy" } | { kind: "done"; r: CheckInResult } | { kind: "error"; message: string };

function resultText(r: CheckInResult) {
  if (r.status === "already") return { icon: "checkmark-done-circle" as const, title: "오늘은 이미 출석했어요", sub: r.studio_name ?? "" };
  if (r.status === "expired") return { icon: "time-outline" as const, title: "QR이 바뀌었어요", sub: "선생님 화면의 새 QR을 다시 찍어 주세요." };
  if (r.status === "not_member")
    return { icon: "alert-circle-outline" as const, title: "연결된 요가원이 아니에요", sub: `${r.studio_name ?? "이 요가원"}에 먼저 연결해 주세요.` };
  const pass =
    r.membership_type === "count" && r.remaining != null
      ? `남은 횟수 ${r.remaining}회${r.total ? ` / ${r.total}회` : ""}`
      : r.membership_type
        ? `${r.membership_name ?? "기간권"}${r.end_date ? `, ${r.end_date.slice(5).replace("-", ".")}까지` : ""}`
        : "쓸 수 있는 수련권이 없어 횟수는 차감하지 않았어요.";
  return {
    icon: "checkmark-circle" as const,
    title: "출석했어요",
    sub: `${r.studio_name ?? ""}\n${pass}\n수련 기록에도 남겨 두었어요.`,
  };
}

// 수련생 QR 출석 — 선생님 화면의 출석 QR(30초마다 바뀜)을 찍는다.
export default function StudentCheckinScanScreen() {
  const navigation = useNavigation();
  const [permission, requestPermission] = useCameraPermissions();
  const [view, setView] = useState<View_>({ kind: "scan" });
  const lockRef = useRef(false);
  const queryClient = useQueryClient();

  const onScanned = async (data: string) => {
    if (lockRef.current) return;
    const token = parseCheckinQr(data);
    if (!token) return;
    lockRef.current = true;
    haptics.medium();
    setView({ kind: "busy" });
    try {
      const r = await checkinApi.studentCheckIn(token);
      if (r.status === "ok" || r.status === "already") {
        haptics.success();
        // 출석하면 수련 기록이 자동으로 생기므로 수련 탭 기록을 새로 불러온다
        queryClient.invalidateQueries({ queryKey: ["profileStats"] });
        queryClient.invalidateQueries({ queryKey: ["allRecords"] });
      } else haptics.error();
      setView({ kind: "done", r });
    } catch (e: any) {
      haptics.error();
      setView({ kind: "error", message: e?.message ?? "출석하지 못했어요" });
    }
  };

  const rescan = () => {
    lockRef.current = false;
    setView({ kind: "scan" });
  };

  const done = view.kind === "done" ? resultText(view.r) : null;
  const ok = view.kind === "done" && (view.r.status === "ok" || view.r.status === "already");

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <DetailHeader onBack={() => navigation.goBack()} title="QR 출석" serif={false} />

      {view.kind === "done" || view.kind === "error" ? (
        <View style={styles.center}>
          <Ionicons
            name={done ? done.icon : "alert-circle-outline"}
            size={72}
            color={ok ? COLORS.success : COLORS.warning}
          />
          <Text style={styles.title}>{done ? done.title : "출석하지 못했어요"}</Text>
          <Text style={styles.sub}>{done ? done.sub : view.kind === "error" ? view.message : ""}</Text>
          {ok ? (
            <Button title="확인" onPress={() => navigation.goBack()} shape="pill" style={styles.btn} />
          ) : (
            <Button title="다시 찍기" onPress={rescan} shape="pill" style={styles.btn} />
          )}
        </View>
      ) : !permission ? (
        <View style={styles.center}>
          <Text style={styles.sub}>카메라를 준비 중이에요…</Text>
        </View>
      ) : !permission.granted ? (
        <View style={styles.center}>
          <Text style={styles.sub}>QR로 출석하려면 카메라 권한이 필요해요.</Text>
          <Button title="권한 허용" onPress={requestPermission} shape="pill" style={styles.btn} />
        </View>
      ) : (
        <View style={styles.cameraWrap}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={view.kind === "scan" ? ({ data }) => onScanned(data) : undefined}
          />
          <View style={styles.frame} />
          <Text style={styles.hint}>
            {view.kind === "busy" ? "출석하는 중이에요…" : "요가원 화면의 출석 QR을 사각형 안에 맞춰 주세요."}
          </Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: SPACING.md, paddingHorizontal: 40 },
  title: { color: COLORS.text, fontSize: 22, fontFamily: FONT.sansBold, textAlign: "center" },
  sub: { color: COLORS.textSecondary, fontSize: 15, fontFamily: FONT.sansRegular, textAlign: "center", lineHeight: 22 },
  btn: { marginTop: SPACING.lg, minWidth: 160 },
  cameraWrap: { flex: 1, position: "relative" },
  frame: {
    position: "absolute",
    top: "28%",
    left: "18%",
    width: "64%",
    aspectRatio: 1,
    borderWidth: 3,
    borderColor: COLORS.white,
    borderRadius: RADIUS.lg + 4,
  },
  hint: {
    position: "absolute",
    bottom: 60,
    alignSelf: "center",
    color: COLORS.white,
    fontSize: 14,
    fontFamily: FONT.sansSemiBold,
    textAlign: "center",
    paddingHorizontal: 24,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowRadius: 4,
  },
});
