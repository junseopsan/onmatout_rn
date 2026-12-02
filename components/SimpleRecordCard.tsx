import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { COLORS } from "../constants/Colors";
import { formatDate } from "../lib/utils/dateFormatter";
import { getAsanaFullImageSource } from "../lib/asanaImages";
import { Record } from "../types/record";
import { FONT } from "../constants/Typography";

interface SimpleRecordCardProps {
  record: Record;
  onPress: (record: Record) => void;
}

export default function SimpleRecordCard({
  record,
  onPress,
}: SimpleRecordCardProps) {
  // 첫 번째 아사나 이미지: 로컬 풀사이즈(_001.png)
  const getFirstAsanaImageSource = () => {
    if (record.asanas && record.asanas.length > 0) {
      const firstAsana = record.asanas[0];
      if (firstAsana && (firstAsana as any).image_number) {
        return getAsanaFullImageSource((firstAsana as any).image_number);
      }
    }
    return null;
  };

  // 추가 아사나 개수 가져오기
  const getAdditionalAsanaCount = () => {
    if (record.asanas && record.asanas.length > 1) {
      return record.asanas.length - 1;
    }
    return 0;
  };

  const imageSource = getFirstAsanaImageSource();
  const additionalCount = getAdditionalAsanaCount();

  return (
    <TouchableOpacity
      style={styles.container}
      onPress={() => onPress(record)}
      activeOpacity={0.7}
    >
      <View style={styles.content}>
        <View style={styles.leftSection}>
          {imageSource ? (
            <View style={styles.imageContainer}>
              <Image
                source={imageSource}
                style={styles.asanaImage}
                contentFit="contain"
                onError={() => {
                  // 이미지 로드 실패 시 조용히 처리
                }}
                onLoad={() => {
                  // 이미지 로드 성공 시 조용히 처리
                }}
              />
              {additionalCount > 0 && (
                <View style={styles.overlay}>
                  <Text style={styles.overlayText}>+{additionalCount}</Text>
                </View>
              )}
            </View>
          ) : (
            <View style={styles.placeholderImage}>
              <Ionicons name="fitness" size={24} color={COLORS.textSecondary} />
              {additionalCount > 0 && (
                <View style={styles.overlay}>
                  <Text style={styles.overlayText}>+{additionalCount}</Text>
                </View>
              )}
            </View>
          )}
          <View style={styles.textSection}>
            <View style={styles.dateRow}>
              <Text style={styles.dateText}>
                {formatDate(
                  record.practice_date || record.date || record.created_at
                )}
              </Text>
              {/* 요가원 출석으로 자동 생긴 기록 */}
              {record.attendance_id ? (
                <View style={styles.attendBadge}>
                  <Ionicons name="checkmark-circle" size={11} color={COLORS.primary} />
                  <Text style={styles.attendBadgeText}>요가원 출석</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.memoText} numberOfLines={2}>
              {record.memo ||
                (record.attendance_id ? "눌러서 오늘 수련을 남겨 보세요" : "메모 없음")}
            </Text>
          </View>
        </View>
        <Ionicons
          name="chevron-forward"
          size={20}
          color={COLORS.textSecondary}
        />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  dateRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 },
  attendBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: COLORS.primary + "22",
  },
  attendBadgeText: { color: COLORS.primary, fontSize: 10, fontFamily: FONT.sansBold },
  container: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    marginBottom: 8,
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
  },
  leftSection: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  imageContainer: {
    width: 50,
    height: 50,
    borderRadius: 8,
    backgroundColor: "white",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
    overflow: "hidden",
    position: "relative",
  },
  asanaImage: {
    width: "80%",
    height: "80%",
  },
  overlay: {
    position: "absolute",
    bottom: 2,
    right: 2,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    borderRadius: 8,
    paddingHorizontal: 4,
    paddingVertical: 2,
    minWidth: 16,
    alignItems: "center",
  },
  overlayText: {
    color: "white",
    fontSize: 10,
    fontFamily: FONT.sansBold,
  },
  placeholderImage: {
    width: 50,
    height: 50,
    borderRadius: 8,
    backgroundColor: COLORS.background,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
    position: "relative",
  },
  textSection: {
    flex: 1,
  },
  dateText: {
    fontSize: 14,
    fontFamily: FONT.sansRegular,
    color: COLORS.textSecondary,
  },
  memoText: {
    fontSize: 16,
    fontFamily: FONT.sansSemiBold,
    color: COLORS.text,
    lineHeight: 20,
  },
});
