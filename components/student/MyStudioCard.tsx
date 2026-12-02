import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { useStudentStudios } from "../../hooks/useStudentStudios";
import { ConnectTeacherSheet } from "./ConnectTeacherSheet";
import { StudentStudioSwitcher } from "./StudentStudioSwitcher";
import { StudioInfoSheet } from "./StudioInfoSheet";

// 수련 탭 맨 위 한 줄: 연결된 요가원과 [소개] 버튼. 연결된 요가원이 없으면 연결 안내.
export function MyStudioCard() {
  const { activeMembership, memberships, loaded, reloadMemberships } = useStudentStudios();
  const [connectOpen, setConnectOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);

  useFocusEffect(
    useCallback(() => {
      reloadMemberships();
    }, [reloadMemberships]),
  );

  if (!loaded) return null;

  if (memberships.length === 0) {
    return (
      <>
        <TouchableOpacity style={[styles.row, styles.rowMuted]} onPress={() => setConnectOpen(true)} activeOpacity={0.7}>
          <Ionicons name="business-outline" size={16} color={COLORS.textSecondary} />
          <Text style={styles.connectText}>요가원과 연결하면 선생님과 요가톡을 할 수 있어요</Text>
          <Ionicons name="chevron-forward" size={14} color={COLORS.textMuted} />
        </TouchableOpacity>
        <ConnectTeacherSheet visible={connectOpen} onClose={() => setConnectOpen(false)} />
      </>
    );
  }

  return (
    <View style={styles.row}>
      <View style={styles.left}>
        <StudentStudioSwitcher />
      </View>
      <TouchableOpacity
        style={styles.infoBtn}
        onPress={() => setInfoOpen(true)}
        activeOpacity={0.85}
        accessibilityLabel="요가원 소개"
      >
        <Text style={styles.infoText}>소개</Text>
        <Ionicons name="chevron-forward" size={13} color={COLORS.textSecondary} />
      </TouchableOpacity>
      <StudioInfoSheet
        visible={infoOpen}
        onClose={() => setInfoOpen(false)}
        studioId={activeMembership?.studio.id ?? null}
        studioName={activeMembership?.studio.name}
      />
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
  left: { flex: 1, flexDirection: "row", alignItems: "center", minWidth: 0 },
  infoBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  infoText: { color: COLORS.textSecondary, fontSize: 13, fontFamily: FONT.sans },
});
