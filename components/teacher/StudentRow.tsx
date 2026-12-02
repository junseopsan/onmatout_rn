import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { COLORS } from "../../constants/Colors";
import { formatPhone } from "../../lib/format";
import type { StudentProfile } from "../../types/teacher";
import { Avatar } from "../ui/Avatar";
import { StatusChip, type StatusKind } from "../ui/StatusChip";
import { FONT } from "../../constants/Typography";

interface StudentRowProps {
  student: StudentProfile;
  onPress?: (student: StudentProfile) => void;
  rightSlot?: React.ReactNode;
  isTeacher?: boolean;
  /** status=active 이지만 활성 수련권이 없을 때 → '수련권 없음' 칩 표시.
   *  호출부가 수련권 정보를 로드한 경우에만 넘긴다(미지정 시 기존 status 그대로). */
  noActivePass?: boolean;
}

export function StudentRow({
  student,
  onPress,
  rightSlot,
  isTeacher,
  noActivePass,
}: StudentRowProps) {
  const customStatus = (student as any).custom_status as
    | string
    | null
    | undefined;
  const hasLinkedUser = !!student.user_id;
  const baseStatus = student.status as StatusKind;
  const effectiveStatus: StatusKind =
    noActivePass && baseStatus === "active" ? "no_pass" : baseStatus;

  return (
    <TouchableOpacity
      style={styles.row}
      onPress={() => onPress?.(student)}
      activeOpacity={0.6}
      disabled={!onPress}
    >
      <Avatar name={student.name} colorKey={student.id || student.name} size={40} />
      <View style={styles.body}>
        <View style={styles.titleLine}>
          <Text style={styles.name} numberOfLines={1}>
            {student.name}
            {student.phone ? (
              <Text style={styles.phoneInline}>{` (${formatPhone(student.phone)})`}</Text>
            ) : null}
          </Text>
          {!hasLinkedUser ? (
            <View style={styles.unlinkedBadge}>
              <Text style={styles.unlinkedBadgeText}>미가입</Text>
            </View>
          ) : null}
          {isTeacher ? (
            <View style={styles.teacherBadge}>
              <Text style={styles.teacherBadgeText}>선생님</Text>
            </View>
          ) : null}
        </View>
        {student.memo ? (
          <Text style={styles.meta} numberOfLines={1}>
            {student.memo}
          </Text>
        ) : null}
      </View>
      <StatusChip
        status={effectiveStatus}
        customLabel={customStatus}
        size="sm"
      />
      {rightSlot ? <View style={{ marginLeft: -4 }}>{rightSlot}</View> : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 4,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  body: { flex: 1, minWidth: 0 },
  titleLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 2,
  },
  name: {
    color: COLORS.text,
    fontSize: 15,
    fontFamily: FONT.sansBold,
    flexShrink: 1,
  },
  meta: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontFamily: FONT.sansRegular,
  },
  phoneInline: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontFamily: FONT.sans,
  },
  teacherBadge: {
    backgroundColor: "rgba(96, 165, 250, 0.18)",
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
    marginLeft: 2,
  },
  teacherBadgeText: { color: COLORS.info, fontSize: 10, fontFamily: FONT.sansBold },
  unlinkedBadge: {
    backgroundColor: COLORS.surfaceDark,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
    marginLeft: 2,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  unlinkedBadgeText: { color: COLORS.textMuted, fontSize: 10, fontFamily: FONT.sansBold },
});
