import { Image } from "expo-image";
import React from "react";
import { Dimensions, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { getAsanaThumbnailSource } from "../../lib/asanaImages";
import type { CollectedCard } from "../../lib/cards";

// "2026-12-10" 을 "12.10" 으로
const monthDay = (d: string) => {
  const [, m, day] = d.split("-").map(Number);
  return m && day ? `${m}.${day}` : "";
};

const COLS = 3;
const GAP = 10;

interface Props {
  cards: CollectedCard[];
  onPress: (card: CollectedCard) => void;
}

// 모은 카드 벽: 최근에 쓴 카드부터. 글 한 편이 한 장이라 같은 아사나가 여러 장일 수 있어, 오른쪽 위에 모은 날을 적는다.
export function CardWall({ cards, onPress }: Props) {
  const w = Math.floor((Dimensions.get("window").width - SPACING.gutter * 2 - GAP * (COLS - 1)) / COLS);
  return (
    <View style={styles.grid}>
      {cards.map((c) => {
        const thumb = getAsanaThumbnailSource(c.asana.image_number ?? null);
        return (
          <TouchableOpacity
            key={c.key}
            style={[styles.card, { width: w, height: Math.round(w * 1.3) }]}
            onPress={() => onPress(c)}
            activeOpacity={0.85}
          >
            <Text style={styles.times}>{monthDay(c.date)}</Text>
            <View style={styles.imgWrap}>
              {thumb ? <Image source={thumb} style={styles.img} contentFit="contain" /> : null}
            </View>
            <Text style={styles.name} numberOfLines={1}>
              {c.asana.sanskrit_name_kr ?? ""}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: GAP },
  card: { borderRadius: 12, backgroundColor: "#F5F0E8", padding: 8, overflow: "hidden" },
  times: {
    position: "absolute",
    top: 6,
    right: 8,
    color: "#8A7F74",
    fontSize: 10,
    fontFamily: FONT.sansBold,
    zIndex: 1,
  },
  imgWrap: { flex: 1, alignItems: "center", justifyContent: "center", marginTop: 6 },
  img: { width: "100%", height: "100%" },
  name: {
    color: "#2D2421",
    fontSize: 11,
    fontFamily: FONT.sansBold,
    textAlign: "center",
    paddingTop: 4,
  },
});
