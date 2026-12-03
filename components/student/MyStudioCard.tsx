import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { COLORS } from "../../constants/Colors";
import { FONT } from "../../constants/Typography";
import { useStudentStudios } from "../../hooks/useStudentStudios";
import { ConnectTeacherSheet } from "./ConnectTeacherSheet";
import { StudentStudioSwitcher } from "./StudentStudioSwitcher";
import { StudioInfoSheet } from "./StudioInfoSheet";

// 수련 탭의 닉네임 옆: 연결된 요가원(누르면 전환)과 소개 버튼. 연결된 요가원이 없으면 연결 버튼.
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
      <View style={styles.wrap}>
        <TouchableOpacity
          style={styles.connect}
          onPress={() => setConnectOpen(true)}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
        >
          <Ionicons name="add" size={14} color={COLORS.textSecondary} />
          <Text style={styles.connectText}>요가원 연결</Text>
        </TouchableOpacity>
        <ConnectTeacherSheet visible={connectOpen} onClose={() => setConnectOpen(false)} />
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.switcher}>
        <StudentStudioSwitcher plain />
      </View>
      <TouchableOpacity
        style={styles.infoBtn}
        onPress={() => setInfoOpen(true)}
        activeOpacity={0.7}
        hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
        accessibilityLabel="요가원 소개"
      >
        <Ionicons name="information-circle-outline" size={16} color={COLORS.textMuted} />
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
  wrap: { flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1, minWidth: 0 },
  switcher: { flexShrink: 1, minWidth: 0 },
  infoBtn: { width: 22, height: 22, alignItems: "center", justifyContent: "center" },
  connect: { flexDirection: "row", alignItems: "center", gap: 2 },
  connectText: { color: COLORS.textSecondary, fontSize: 13, fontFamily: FONT.sans },
});
