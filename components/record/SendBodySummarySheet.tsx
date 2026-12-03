import React, { useMemo, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { useAuth } from "../../hooks/useAuth";
import { useAllRecords } from "../../hooks/useDashboard";
import { useStudentStudios } from "../../hooks/useStudentStudios";
import { yogaTalkApi } from "../../lib/api/yogaTalk";
import { buildBodySummary } from "../../lib/bodySummary";
import { haptics } from "../../lib/haptics";
import { Button } from "../ui/Button";
import { PillInput } from "../ui/PillInput";
import { Sheet } from "../ui/Sheet";
import { LoadingDots } from "../ui/LoadingDots";

interface Props {
  visible: boolean;
  onClose: () => void;
  /** 보낸 뒤 그 대화로 이동할 때 쓴다 */
  onSent: (threadId: string, studioName: string) => void;
}

// 최근 2주 몸 상태 요약을 연결된 요가원 선생님에게 요가톡으로 보낸다.
// 보내기 전에 내용을 그대로 보여 주고, 한마디를 덧붙일 수 있다.
export function SendBodySummarySheet({ visible, onClose, onSent }: Props) {
  const { user } = useAuth();
  const { activeMembership } = useStudentStudios();
  const { data: records, isLoading } = useAllRecords(user?.id);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);

  const summary = useMemo(() => buildBodySummary(records ?? []), [records]);
  const empty = summary.recordCount === 0;

  const send = async () => {
    if (!user?.id || !activeMembership || sending || empty) return;
    setSending(true);
    try {
      const thread = await yogaTalkApi.getOrCreateThread({
        teacherUserId: activeMembership.teacherId,
        studentProfileId: activeMembership.studentProfileId,
        classId: null,
        title: `${activeMembership.studio.name} 선생님과의 대화`,
        category: "general",
      });
      const body = note.trim() ? `${summary.text}\n\n${note.trim()}` : summary.text;
      await yogaTalkApi.sendMessage({
        threadId: thread.id,
        senderUserId: user.id,
        senderType: "student",
        body,
      });
      haptics.success();
      setNote("");
      onClose();
      onSent(thread.id, activeMembership.studio.name);
    } catch (e: any) {
      Alert.alert("보내지 못했어요", e?.message ?? "잠시 후 다시 시도해 주세요.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="선생님께 몸 상태 보내기"
      description={
        activeMembership
          ? `${activeMembership.studio.name} 선생님과의 요가톡으로 보내요.`
          : "연결된 요가원이 없어요."
      }
      footer={
        <Button
          title="요가톡으로 보내기"
          onPress={send}
          loading={sending}
          disabled={!activeMembership || empty || isLoading}
          fullWidth
        />
      }
    >
      {isLoading ? (
        <LoadingDots style={{ marginVertical: 24 }} />
      ) : empty ? (
        <Text style={styles.muted}>
          최근 2주 동안 남긴 수련 기록이 없어요. 수련을 기록하고 몸 상태를 체크하면 여기에서 정리해 보낼 수 있어요.
        </Text>
      ) : (
        <>
          <View style={styles.preview}>
            <Text style={styles.previewText}>{summary.text}</Text>
          </View>
          {summary.checkedCount === 0 ? (
            <Text style={styles.muted}>
              이 기간에 몸 상태를 체크한 기록이 없어서 수련 횟수와 메모만 들어가요.
            </Text>
          ) : null}
          <PillInput
            label="덧붙일 말 (선택)"
            value={note}
            onChangeText={setNote}
            placeholder="예) 후굴할 때 허리가 특히 불편해요"
            multiline
            maxLength={300}
            containerStyle={{ marginTop: SPACING.md }}
          />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  preview: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
  },
  previewText: { color: COLORS.text, fontSize: 14, fontFamily: FONT.sansRegular, lineHeight: 22 },
  muted: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontFamily: FONT.sansRegular,
    lineHeight: 19,
    marginTop: SPACING.sm,
  },
});
