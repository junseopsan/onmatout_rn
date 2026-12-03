import { Ionicons } from "@expo/vector-icons";
import React, { useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { haptics } from "../../lib/haptics";

interface Props {
  /** 오늘이나 어제 카드를 더 쓸 수 있는지 */
  canWriteCard: boolean;
  onPick: (mode: "card" | "record") => void;
}

// 수련 탭 머리의 + 버튼. 누르면 바로 아래에 "카드 / 기록" 두 가지가 나온다.
export function AddRecordMenu({ canWriteCard, onPick }: Props) {
  const btnRef = useRef<View>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  const open = () => {
    haptics.select();
    btnRef.current?.measureInWindow((x, y, _w, h) => setPos({ x, y: y + h + 6 }));
  };
  const pick = (mode: "card" | "record") => {
    setPos(null);
    onPick(mode);
  };

  return (
    <>
      <TouchableOpacity
        ref={btnRef}
        style={styles.btn}
        onPress={open}
        activeOpacity={0.8}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        accessibilityLabel="새로 쓰기"
      >
        <Ionicons name="add" size={22} color={COLORS.white} />
      </TouchableOpacity>

      <Modal visible={!!pos} transparent animationType="fade" onRequestClose={() => setPos(null)}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setPos(null)}>
          {pos ? (
            <View style={[styles.menu, { left: pos.x, top: pos.y }]}>
              <TouchableOpacity
                style={styles.item}
                onPress={() => pick("card")}
                disabled={!canWriteCard}
                activeOpacity={0.7}
              >
                <Ionicons
                  name="albums-outline"
                  size={18}
                  color={canWriteCard ? COLORS.text : COLORS.textMuted}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, !canWriteCard && { color: COLORS.textMuted }]}>카드</Text>
                  <Text style={styles.desc}>
                    {canWriteCard ? "아사나 한 장과 그에 대한 생각" : "오늘과 어제 카드를 모두 모았어요"}
                  </Text>
                </View>
              </TouchableOpacity>
              <View style={styles.sep} />
              <TouchableOpacity style={styles.item} onPress={() => pick("record")} activeOpacity={0.7}>
                <Ionicons name="create-outline" size={18} color={COLORS.text} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>기록</Text>
                  <Text style={styles.desc}>오늘 수련한 아사나와 메모</Text>
                </View>
              </TouchableOpacity>
            </View>
          ) : null}
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.primary,
  },
  menu: {
    position: "absolute",
    width: 230,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingVertical: 4,
    shadowColor: "#000",
    shadowOpacity: 0.45,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 12,
  },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: COLORS.border, marginHorizontal: SPACING.lg },
  label: { color: COLORS.text, fontSize: 15, fontFamily: FONT.sansBold },
  desc: { color: COLORS.textSecondary, fontSize: 12, fontFamily: FONT.sansRegular, marginTop: 2 },
});
