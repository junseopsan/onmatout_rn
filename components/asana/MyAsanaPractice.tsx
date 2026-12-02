import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import React, { useState } from "react";
import { Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Button } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { PillInput } from "../ui/PillInput";
import { Sheet } from "../ui/Sheet";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { useNotification } from "../../contexts/NotificationContext";
import { useAuth } from "../../hooks/useAuth";
import { useAsanaLogMutations, useAsanaLogs } from "../../hooks/useAsanaLogs";
import type { AsanaPracticeLog } from "../../lib/api/asanaLogs";
import { haptics } from "../../lib/haptics";
import { FONT } from "../../constants/Typography";

const FEELINGS = [
  { value: 1, label: "힘들었어요" },
  { value: 2, label: "조금 힘듦" },
  { value: 3, label: "보통" },
  { value: 4, label: "좋았어요" },
  { value: 5, label: "아주 좋았어요" },
];

const feelingLabel = (v: number | null) =>
  FEELINGS.find((f) => f.value === v)?.label ?? null;

function formatHold(sec: number | null) {
  if (sec == null) return null;
  if (sec < 60) return `${sec}초`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s === 0 ? `${m}분` : `${m}분 ${s}초`;
}

function formatDate(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  const week = ["일", "월", "화", "수", "목", "금", "토"];
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${week[d.getDay()]})`;
}

interface Props {
  asanaId: string;
  asanaName?: string | null;
}

// 아사나 상세 하단 "내 수련 기록" — 이 아사나를 할 때마다 한 줄씩 쌓는다.
export function MyAsanaPractice({ asanaId, asanaName }: Props) {
  const navigation = useNavigation();
  const { user, isAuthenticated } = useAuth();
  const { showSnackbar } = useNotification();
  const userId = user?.id;
  const { logs, recordCount } = useAsanaLogs(userId, asanaId);
  const { create, update, remove } = useAsanaLogMutations(userId, asanaId);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<AsanaPracticeLog | null>(null);
  const [hold, setHold] = useState("");
  const [feeling, setFeeling] = useState<number | null>(null);
  const [note, setNote] = useState("");

  if (!isAuthenticated || !userId) {
    return (
      <View style={styles.section}>
        <Text style={styles.title}>내 수련 기록</Text>
        <TouchableOpacity
          style={styles.loginBox}
          onPress={() => navigation.navigate("Auth" as never)}
          activeOpacity={0.8}
        >
          <Text style={styles.muted}>
            로그인하면 이 아사나를 할 때마다 기록을 쌓을 수 있어요.
          </Text>
          <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
        </TouchableOpacity>
      </View>
    );
  }

  const items = logs.data ?? [];
  const lastHold = items.find((l) => l.hold_seconds != null)?.hold_seconds ?? null;
  const summaryParts = [
    `${items.length}번 기록`,
    lastHold != null ? `최근 유지 ${formatHold(lastHold)}` : null,
    recordCount.data ? `수련 일지 ${recordCount.data}회 포함` : null,
  ].filter(Boolean);

  const openNew = () => {
    setEditing(null);
    setHold("");
    setFeeling(null);
    setNote("");
    setSheetOpen(true);
  };

  const openEdit = (log: AsanaPracticeLog) => {
    setEditing(log);
    setHold(log.hold_seconds != null ? String(log.hold_seconds) : "");
    setFeeling(log.feeling);
    setNote(log.note ?? "");
    setSheetOpen(true);
  };

  const save = async () => {
    const trimmedHold = hold.trim();
    const holdNum = trimmedHold === "" ? null : Number(trimmedHold);
    if (holdNum !== null && (!Number.isInteger(holdNum) || holdNum < 0)) {
      showSnackbar("유지 시간은 0 이상의 숫자(초)로 입력해 주세요.", "error");
      return;
    }
    if (holdNum === null && feeling === null && !note.trim()) {
      showSnackbar("유지 시간, 느낌, 메모 중 하나는 남겨 주세요.", "error");
      return;
    }
    const input = {
      hold_seconds: holdNum,
      feeling,
      note: note.trim() || null,
    };
    try {
      if (editing) {
        await update.mutateAsync({ id: editing.id, input });
      } else {
        await create.mutateAsync(input);
      }
      haptics.success();
      setSheetOpen(false);
      showSnackbar(editing ? "기록을 고쳤어요" : "기록을 남겼어요", "success");
    } catch (e: any) {
      haptics.error();
      showSnackbar(e?.message ?? "저장하지 못했어요", "error");
    }
  };

  const confirmDelete = () => {
    if (!editing) return;
    Alert.alert("기록 삭제", "이 기록을 지울까요?", [
      { text: "취소", style: "cancel" },
      {
        text: "삭제",
        style: "destructive",
        onPress: async () => {
          try {
            await remove.mutateAsync(editing.id);
            setSheetOpen(false);
            showSnackbar("기록을 지웠어요", "success");
          } catch (e: any) {
            showSnackbar(e?.message ?? "삭제하지 못했어요", "error");
          }
        },
      },
    ]);
  };

  const saving = create.isPending || update.isPending;

  return (
    <View style={styles.section}>
      <View style={styles.titleRow}>
        <Text style={styles.title}>내 수련 기록</Text>
        <Button
          title="기록 남기기"
          onPress={openNew}
          size="small"
          shape="pill"
          prefix={<Ionicons name="add" size={16} color={COLORS.white} />}
        />
      </View>

      {logs.isLoading ? null : items.length === 0 ? (
        <Text style={styles.muted}>
          {asanaName ? `${asanaName}을(를) ` : "이 아사나를 "}
          수련한 날 기록을 남겨 보세요.{"\n"}유지 시간과 느낌이 쌓이면 변화가
          보여요.
        </Text>
      ) : (
        <>
          <Text style={styles.summary}>{summaryParts.join(", ")}</Text>
          {items.slice(0, 10).map((log) => {
            const meta = [formatHold(log.hold_seconds), feelingLabel(log.feeling)]
              .filter(Boolean)
              .join(", ");
            return (
              <TouchableOpacity
                key={log.id}
                style={styles.row}
                onPress={() => openEdit(log)}
                activeOpacity={0.8}
              >
                <View style={styles.dot} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowDate}>{formatDate(log.practiced_on)}</Text>
                  {meta ? <Text style={styles.rowMeta}>{meta}</Text> : null}
                  {log.note ? (
                    <Text style={styles.rowNote} numberOfLines={3}>
                      {log.note}
                    </Text>
                  ) : null}
                </View>
              </TouchableOpacity>
            );
          })}
          {items.length > 10 ? (
            <Text style={styles.muted}>최근 10개만 보여요.</Text>
          ) : null}
        </>
      )}

      <Sheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editing ? "기록 고치기" : "오늘의 기록"}
        description={asanaName ?? undefined}
        footer={
          <View style={styles.footer}>
            {editing ? (
              <Button
                title="삭제"
                variant="outline"
                onPress={confirmDelete}
                style={{ flex: 1 }}
              />
            ) : null}
            <Button
              title="저장"
              onPress={save}
              loading={saving}
              disabled={saving}
              style={{ flex: 2 }}
            />
          </View>
        }
      >
        <PillInput
          label="유지 시간"
          value={hold}
          onChangeText={(t) => setHold(t.replace(/[^0-9]/g, ""))}
          placeholder="예: 30"
          keyboardType="number-pad"
          suffix="초"
        />
        <Text style={styles.fieldLabel}>느낌</Text>
        <View style={styles.chips}>
          {FEELINGS.map((f) => (
            <Chip
              key={f.value}
              label={f.label}
              size="sm"
              active={feeling === f.value}
              onPress={() => setFeeling(feeling === f.value ? null : f.value)}
            />
          ))}
        </View>
        <PillInput
          label="메모"
          value={note}
          onChangeText={setNote}
          placeholder="예: 왼쪽 햄스트링이 덜 당겼다. 호흡 5번 유지."
          multiline
          maxLength={2000}
        />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: SPACING.xl },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: SPACING.md,
  },
  title: { fontSize: 20, fontFamily: FONT.sansBold, color: COLORS.text },
  summary: {
    color: COLORS.primary,
    fontSize: 13,
    fontFamily: FONT.sansBold,
    marginBottom: SPACING.md,
  },
  muted: { color: COLORS.textMuted, fontSize: 14, fontFamily: FONT.sansRegular, lineHeight: 21, flex: 1 },
  loginBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    marginTop: SPACING.sm,
  },
  row: {
    flexDirection: "row",
    gap: SPACING.md,
    paddingVertical: SPACING.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
    marginTop: 6,
  },
  rowDate: { color: COLORS.text, fontSize: 14, fontFamily: FONT.sansSemiBold },
  rowMeta: { color: COLORS.textSecondary, fontSize: 13, fontFamily: FONT.sansRegular, marginTop: 2 },
  rowNote: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontFamily: FONT.sansRegular,
    lineHeight: 19,
    marginTop: 4,
  },
  fieldLabel: {
    color: COLORS.text,
    fontSize: 13,
    fontFamily: FONT.sansSemiBold,
    marginBottom: SPACING.sm,
    paddingHorizontal: 4,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: SPACING.md,
  },
  footer: { flexDirection: "row", gap: SPACING.sm },
});
