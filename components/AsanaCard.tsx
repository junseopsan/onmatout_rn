import { Image } from "expo-image";
import React, { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { COLORS } from "../constants/Colors";
import { CATEGORIES } from "../constants/categories";
import { Asana, asanasAPI } from "../lib/api/asanas";
import { getAsanaThumbnailSource } from "../lib/asanaImages";
import { haptics } from "../lib/haptics";
import { AsanaCategory } from "../types/asana";
import { FONT } from "../constants/Typography";

interface AsanaCardProps {
  asana: Asana;
  onPress: (asana: Asana) => void;
  isFavorite?: boolean;
  onFavoriteToggle?: (asanaId: string, isFavorite: boolean) => void;
  showFavoriteIndicator?: boolean;
  /** 내가 모은 카드면 true (카드 아래쪽에 작은 표시) */
  collected?: boolean;
  /** 3열 그리드용 작은 카드 (아사나 탭). 같은 구성에 크기만 줄인다 */
  compact?: boolean;
  userId?: string;
}

// 시퀀스 빌더의 카드 디자인과 동일 — 따뜻한 베이지 카드 + 카테고리 pill + serif 한글 + uppercase 영문
export const AsanaCard = React.memo(
  function AsanaCard({
    asana,
    onPress,
    isFavorite = false,
    collected = false,
    onFavoriteToggle,
    showFavoriteIndicator = true,
    compact = false,
    userId,
  }: AsanaCardProps) {
    const [favorite, setFavorite] = useState(isFavorite);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
      setFavorite(isFavorite);
    }, [isFavorite, asana.id]);

    const handleFavoriteToggle = async (e: any) => {
      e.stopPropagation();
      if (isLoading) return;
      haptics.light();
      setIsLoading(true);
      try {
        const result = await asanasAPI.toggleFavorite(asana.id, userId);
        if (result.success) {
          const next = !favorite;
          setFavorite(next);
          onFavoriteToggle?.(asana.id, next);
        }
      } catch (err) {
        console.error("즐겨찾기 토글 에러:", err);
      } finally {
        setIsLoading(false);
      }
    };

    const imageSource = useMemo(
      () => getAsanaThumbnailSource(asana.image_number),
      [asana.image_number],
    );

    const categoryInfo = useMemo(() => {
      const c = CATEGORIES[asana.category_key as AsanaCategory];
      if (c) return { label: c.label, color: c.color };
      return { label: "기타", color: COLORS.textSecondary };
    }, [asana.category_key]);

    return (
      <Pressable
        style={({ pressed }) => [styles.card, compact && styles.cardC, pressed && { opacity: 0.92 }]}
        onPress={() => onPress(asana)}
      >
        {/* 카테고리 pill */}
        <View
          style={[
            styles.catBadge,
            compact && styles.catBadgeC,
            // 80% alpha — 살짝 비치는 톤
            { backgroundColor: `${categoryInfo.color}CC` },
          ]}
        >
          <Text style={[styles.catBadgeText, compact && { fontSize: 9 }]} numberOfLines={1}>
            {categoryInfo.label}
          </Text>
        </View>

        {/* 모은 카드 표시 */}
        {collected ? (
          <View style={[styles.collectedMark, compact && styles.collectedMarkC]}>
            <Text style={[styles.collectedText, compact && { fontSize: 9 }]}>모음</Text>
          </View>
        ) : null}

        {/* 즐겨찾기 하트 */}
        {showFavoriteIndicator && onFavoriteToggle ? (
          <TouchableOpacity
            style={[styles.favBtn, compact && styles.favBtnC]}
            onPress={handleFavoriteToggle}
            disabled={isLoading}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={[styles.favIcon, compact && { fontSize: 15 }, favorite && styles.favIconActive]}>
              {favorite ? "♥" : "♡"}
            </Text>
          </TouchableOpacity>
        ) : null}

        {/* 이미지 */}
        <View style={[styles.imageWrap, compact && styles.imageWrapC]}>
          {imageSource ? (
            <Image
              source={imageSource}
              style={styles.image}
              contentFit="contain"
              cachePolicy="memory-disk"
              transition={0}
            />
          ) : (
            <View style={styles.imageFallback}>
              <Text style={styles.imageFallbackText}>
                {asana.sanskrit_name_kr.charAt(0)}
              </Text>
            </View>
          )}
        </View>

        {/* 푸터 — 한글 (serif) + 영문 (uppercase) */}
        <View style={[styles.footer, compact && { paddingTop: 4 }]}>
          <Text style={[styles.name, compact && styles.nameC]} numberOfLines={1}>
            {asana.sanskrit_name_kr}
          </Text>
          <Text style={[styles.sub, compact && styles.subC]} numberOfLines={1}>
            {asana.sanskrit_name_en}
          </Text>
        </View>
      </Pressable>
    );
  },
  (prev, next) =>
    prev.asana.id === next.asana.id &&
    prev.isFavorite === next.isFavorite &&
    prev.collected === next.collected &&
    prev.compact === next.compact &&
    prev.asana.image_number === next.asana.image_number &&
    prev.asana.category_key === next.asana.category_key &&
    prev.asana.sanskrit_name_kr === next.asana.sanskrit_name_kr &&
    prev.asana.sanskrit_name_en === next.asana.sanskrit_name_en,
);

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#F5F0E8", // 따뜻한 베이지 — 요가 매트 톤
    borderRadius: 20,
    overflow: "hidden",
    padding: 14,
    position: "relative",
    minHeight: 220,
  },
  // 3열 그리드용 작은 카드
  cardC: { borderRadius: 14, padding: 8, minHeight: 150 },
  catBadgeC: { top: 6, left: 6, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 6 },
  collectedMarkC: { left: 6, bottom: undefined, top: 24, paddingHorizontal: 5 },
  favBtnC: { top: 2, right: 2, width: 26, height: 26 },
  imageWrapC: { minHeight: 76, marginTop: 16 },
  nameC: { fontSize: 12, fontFamily: FONT.sansSemiBold, fontWeight: undefined },
  subC: { fontSize: 8, marginTop: 1, letterSpacing: 0.4 },
  catBadge: {
    position: "absolute",
    top: 12,
    left: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    zIndex: 2,
  },
  collectedMark: {
    position: "absolute",
    left: 12,
    bottom: 12,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: "#2D2421",
    zIndex: 2,
  },
  collectedText: { color: "#F5F0E8", fontSize: 10, fontFamily: FONT.sansBold },
  catBadgeText: { color: COLORS.white, fontSize: 11, fontFamily: FONT.sansBold },
  favBtn: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  favIcon: { fontSize: 18, fontFamily: FONT.sansRegular, color: "#B0A89D" },
  favIconActive: { color: "#EF4444" },
  imageWrap: {
    flex: 1,
    width: "100%",
    minHeight: 110,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
  },
  image: { width: "100%", height: "100%" },
  imageFallback: {
    width: "70%",
    height: "70%",
    borderRadius: 12,
    backgroundColor: "#E8DFD2",
    alignItems: "center",
    justifyContent: "center",
  },
  imageFallbackText: { color: "#7B6F65", fontSize: 32, fontFamily: FONT.sansRegular },
  footer: { alignItems: "center", paddingTop: 6 },
  name: {
    color: "#2D2421",
    fontSize: 15,
    fontWeight: "500",
    fontFamily: "Georgia",
    textAlign: "center",
  },
  sub: {
    color: "#7B6F65",
    fontSize: 9,
    marginTop: 2,
    letterSpacing: 0.7,
    textTransform: "uppercase",
    fontFamily: FONT.sansSemiBold,
    textAlign: "center",
  },
});
