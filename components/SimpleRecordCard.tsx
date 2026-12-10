import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { COLORS } from "../constants/Colors";
import { FONT } from "../constants/Typography";
import { getAsanaThumbnailSource } from "../lib/asanaImages";
import { formatDate } from "../lib/utils/dateFormatter";
import { Record } from "../types/record";

interface SimpleRecordCardProps {
  record: Record;
  onPress: (record: Record) => void;
}

// 수련 탭 기록 목록의 한 줄. 바탕 상자 없이 아래 가는 선으로 나눈다.
// 왼쪽은 첫 아사나 그림, 오른쪽은 수련한 날과 아사나 개수, 그 아래 메모 두 줄.
export default function SimpleRecordCard({ record, onPress }: SimpleRecordCardProps) {
  const asanas = (Array.isArray(record.asanas) ? record.asanas : []) as any[];
  const first = asanas[0] && typeof asanas[0] === "object" ? asanas[0] : null;
  const imageSource = first?.image_number ? getAsanaThumbnailSource(first.image_number) : null;
  const hasPhotos = Array.isArray(record.photos) && record.photos.length > 0;

  // 올해 기록이면 연도는 뺀다
  const full = formatDate(record.practice_date || record.date || record.created_at);
  const thisYear = `${new Date().getFullYear()}년 `;
  const date = full.startsWith(thisYear) ? full.slice(thisYear.length) : full;

  // 메모가 없으면 수련한 아사나 이름을 보인다
  const firstName: string = first?.sanskrit_name_kr ?? "";
  const fallback = firstName
    ? asanas.length > 1
      ? `${firstName} 외 ${asanas.length - 1}개`
      : firstName
    : "";
  const memo = (record.memo ?? "").trim();

  return (
    <TouchableOpacity style={styles.row} onPress={() => onPress(record)} activeOpacity={0.7}>
      <View style={styles.thumb}>
        {imageSource ? (
          <Image source={imageSource} style={styles.thumbImg} contentFit="contain" />
        ) : (
          <Ionicons name="leaf-outline" size={20} color="#9A8F84" />
        )}
      </View>
      <View style={styles.text}>
        <View style={styles.meta}>
          <Text style={styles.date}>{date}</Text>
          {hasPhotos ? <Ionicons name="image-outline" size={13} color={COLORS.textMuted} /> : null}
          <View style={{ flex: 1 }} />
          {asanas.length > 0 ? <Text style={styles.count}>아사나 {asanas.length}개</Text> : null}
        </View>
        <Text style={[styles.memo, !memo && { color: COLORS.textSecondary }]} numberOfLines={2}>
          {memo || fallback}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: 10,
    backgroundColor: "#F5F0E8",
    padding: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  thumbImg: { width: "100%", height: "100%" },
  text: { flex: 1 },
  meta: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 },
  date: { color: COLORS.textSecondary, fontSize: 13, fontFamily: FONT.sans },
  count: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONT.sans },
  memo: { color: COLORS.text, fontSize: 14, lineHeight: 21, fontFamily: FONT.sansRegular },
});
