import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { FONT, TEXT } from "../../constants/Typography";
import { useStudentStudios } from "../../hooks/useStudentStudios";
import { haptics } from "../../lib/haptics";
import { RootStackParamList } from "../../navigation/types";
import { Sheet } from "../ui/Sheet";

type Nav = NativeStackNavigationProp<RootStackParamList>;

// plain: 테두리와 배경 없이 글자만 (닉네임 옆에 놓을 때)
export function StudentStudioSwitcher({ plain = false }: { plain?: boolean } = {}) {
  const navigation = useNavigation<Nav>();
  const {
    memberships,
    activeStudentProfileId,
    activeStudio,
    setActiveProfile,
    loaded,
  } = useStudentStudios();
  const [open, setOpen] = useState(false);

  if (!loaded) return null;
  if (memberships.length === 0) return null;

  const label = activeStudio?.name ?? "요가원 선택";

  return (
    <>
      <TouchableOpacity
        onPress={() => setOpen(true)}
        activeOpacity={0.85}
        style={plain ? styles.plain : styles.pill}
        hitSlop={plain ? { top: 8, bottom: 8, left: 4, right: 4 } : undefined}
      >
        <Ionicons
          name="storefront-outline"
          size={plain ? 13 : 14}
          color={plain ? COLORS.textSecondary : COLORS.text}
        />
        <Text style={[styles.pillLabel, plain && styles.plainLabel]} numberOfLines={1}>
          {label}
        </Text>
        {memberships.length > 1 ? (
          <Ionicons name="chevron-down" size={14} color={COLORS.textSecondary} />
        ) : null}
      </TouchableOpacity>

      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title="등록된 요가원"
      >
        <View style={styles.list}>
          {memberships.map((m) => {
            const isActive = m.studentProfileId === activeStudentProfileId;
            return (
              <TouchableOpacity
                key={m.studentProfileId}
                onPress={async () => {
                  haptics.select();
                  await setActiveProfile(m.studentProfileId);
                  setOpen(false);
                }}
                style={[styles.row, isActive && styles.rowActive]}
                activeOpacity={0.85}
              >
                <Ionicons
                  name={isActive ? "radio-button-on" : "radio-button-off"}
                  size={20}
                  color={isActive ? COLORS.primary : COLORS.textMuted}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowName} numberOfLines={1}>
                    {m.studio.name}
                  </Text>
                  {m.studio.location ? (
                    <View style={styles.rowSubLine}>
                      <Ionicons
                        name="location-outline"
                        size={13}
                        color={COLORS.textSecondary}
                      />
                      <Text style={styles.rowSub} numberOfLines={1}>
                        {m.studio.location}
                      </Text>
                    </View>
                  ) : null}
                  {m.studio.phone ? (
                    <View style={styles.rowSubLine}>
                      <Ionicons
                        name="call-outline"
                        size={13}
                        color={COLORS.textSecondary}
                      />
                      <Text style={styles.rowSub} numberOfLines={1}>
                        {m.studio.phone}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => {
            setOpen(false);
            navigation.navigate("AuthMatch", { title: "요가원 등록" });
          }}
          activeOpacity={0.85}
        >
          <Ionicons name="add" size={16} color={COLORS.white} />
          <Text style={styles.addBtnText}>다른 요가원</Text>
        </TouchableOpacity>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: SPACING.md,
    height: 40,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignSelf: "flex-start",
    maxWidth: "100%",
  },
  plain: { flexDirection: "row", alignItems: "center", gap: 4 },
  plainLabel: { color: COLORS.textSecondary, fontFamily: FONT.sans, fontSize: 13, maxWidth: 170 },
  pillLabel: {
    ...TEXT.captionMed,
    color: COLORS.text,
    fontSize: 12,
    fontFamily: FONT.sansBold,
    maxWidth: 140,
  },
  list: { marginBottom: SPACING.md },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    backgroundColor: COLORS.surfaceDark,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    marginBottom: SPACING.sm,
  },
  rowActive: {
    borderColor: COLORS.accent,
    backgroundColor: "rgba(255, 255, 255, 0.05)",
  },
  rowName: { ...TEXT.bodyMed, color: COLORS.text },
  rowSubLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
  },
  rowSub: { ...TEXT.caption, color: COLORS.textSecondary, flex: 1 },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 14,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
  },
  addBtnText: { color: COLORS.white, fontSize: 13, fontFamily: FONT.sansBold },
});
