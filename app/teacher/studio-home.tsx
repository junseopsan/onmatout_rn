import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useState } from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StudioSwitcher } from "../../components/teacher/StudioSwitcher";
import { DetailHeader } from "../../components/ui/DetailHeader";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { COLORS } from "../../constants/Colors";
import { SPACING } from "../../constants/Design";
import { usePivotStudios } from "../../hooks/usePivotStudios";
import { RootStackParamList } from "../../navigation/types";
import { AttendanceBody } from "./attendance-body";
import { MembersBody } from "./members-body";

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Segment = "attendance" | "members";

// 내 요가원 (선생님 계정 전용) — 수련 탭, 설정에서 들어오는 화면.
// [출석 | 수련생] 세그먼트(출석은 수업 없이 요가원 단위), 공유용 시퀀스, 초대 QR, 수련권 상품(원장)을 모아 둔다.
export default function TeacherStudioHomeScreen() {
  const navigation = useNavigation<Nav>();
  const { activeStudio, isDirectorOfActive } = usePivotStudios();
  const [segment, setSegment] = useState<Segment>("attendance");

  const hit = { top: 8, bottom: 8, left: 8, right: 8 };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <DetailHeader
        title="내 요가원"
        onBack={() => navigation.goBack()}
        trailingSlot={
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.headerIconBtn}
              onPress={() => navigation.navigate("TeacherRoutineList")}
              hitSlop={hit}
              accessibilityLabel="공유용 시퀀스"
            >
              <Ionicons name="list-outline" size={22} color={COLORS.text} />
            </TouchableOpacity>
            {activeStudio ? (
              <TouchableOpacity
                style={styles.headerIconBtn}
                onPress={() => navigation.navigate("TeacherStudioInvite")}
                hitSlop={hit}
                accessibilityLabel="초대 QR"
              >
                <Ionicons name="qr-code-outline" size={22} color={COLORS.text} />
              </TouchableOpacity>
            ) : null}
            {isDirectorOfActive && activeStudio ? (
              <TouchableOpacity
                style={styles.headerIconBtn}
                onPress={() =>
                  navigation.navigate("TeacherMembershipPlans", {
                    studioId: activeStudio.id,
                    studioName: activeStudio.name,
                  })
                }
                hitSlop={hit}
                accessibilityLabel="수련권 상품"
              >
                <Ionicons name="ticket-outline" size={22} color={COLORS.text} />
              </TouchableOpacity>
            ) : null}
          </View>
        }
      />

      <View style={styles.switcherWrap}>
        <StudioSwitcher />
      </View>

      <View style={styles.segmentWrap}>
        <SegmentedControl<Segment>
          options={[
            { value: "attendance", label: "출석" },
            { value: "members", label: "수련생" },
          ]}
          value={segment}
          onChange={setSegment}
        />
      </View>

      {segment === "attendance" ? <AttendanceBody /> : <MembersBody />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 2 },
  headerIconBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  switcherWrap: {
    paddingHorizontal: SPACING.gutter,
    paddingBottom: SPACING.sm,
  },
  segmentWrap: {
    paddingHorizontal: SPACING.gutter,
    paddingBottom: SPACING.md,
  },
});
