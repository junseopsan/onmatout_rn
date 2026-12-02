import { Image } from "expo-image";
import React from "react";
import { Dimensions, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { getAsanaThumbnailSource } from "../../lib/asanaImages";

export type SequenceGridItem = {
  id: string;
  asanas: {
    id: string;
    sanskrit_name_kr: string;
    image_number: string | null;
  };
};

const COLS = 3;
const GAP = 10;

interface Props {
  items: SequenceGridItem[];
  onPressAsana: (asanaId: string) => void;
  /** 격자 바깥의 좌우 여백 합. 카드 너비 계산에 쓴다. */
  horizontalInset?: number;
}

// 시퀀스의 아사나를 순서대로 보여 주는 격자. 모든 줄이 왼쪽에서 오른쪽으로 읽히고,
// 순서는 카드 왼쪽 위의 번호로 안다. (지그재그 배치와 화살표는 따라 읽기 어려워서 쓰지 않는다)
export function SequenceGrid({ items, onPressAsana, horizontalInset = SPACING.gutter * 2 }: Props) {
  const cardW = Math.floor((Dimensions.get("window").width - horizontalInset - GAP * (COLS - 1)) / COLS);
  return (
    <View style={styles.grid}>
      {items.map((it, i) => {
        const thumb = getAsanaThumbnailSource(it.asanas.image_number);
        return (
          <TouchableOpacity
            key={it.id}
            style={[styles.card, { width: cardW, height: cardW + 22 }]}
            onPress={() => onPressAsana(it.asanas.id)}
            activeOpacity={0.85}
          >
            <Text style={styles.order}>{i + 1}</Text>
            <View style={styles.imgWrap}>
              {thumb ? (
                <Image source={thumb} style={styles.img} contentFit="contain" />
              ) : (
                <Text style={styles.fallback}>{it.asanas.sanskrit_name_kr.charAt(0)}</Text>
              )}
            </View>
            <Text style={styles.name} numberOfLines={1}>
              {it.asanas.sanskrit_name_kr}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: GAP },
  card: {
    borderRadius: 12,
    backgroundColor: "#F5F0E8",
    padding: 6,
    overflow: "hidden",
  },
  order: {
    position: "absolute",
    top: 6,
    left: 8,
    color: "#8A7F74",
    fontSize: 11,
    fontFamily: FONT.sansBold,
    zIndex: 1,
  },
  imgWrap: { flex: 1, width: "100%", marginTop: 12, alignItems: "center", justifyContent: "center" },
  img: { width: "100%", height: "100%" },
  fallback: { color: "#2D2421", fontSize: 28, fontFamily: FONT.sansSemiBold },
  name: {
    color: "#2D2421",
    fontSize: 11,
    fontFamily: FONT.sansBold,
    textAlign: "center",
    paddingTop: 2,
    paddingHorizontal: 2,
  },
});
