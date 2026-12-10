import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import React, { useEffect, useMemo, useState } from "react";
import {
  Dimensions,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS } from "../constants/Colors";
import { CATEGORIES, CATEGORY_ORDER } from "../constants/categories";
import { FONT } from "../constants/Typography";
import { filterAsanasByQuery, useAllAsanasForFeed } from "../hooks/useAsanas";
import { Asana } from "../lib/api/asanas";
import { getAsanaThumbnailSource } from "../lib/asanaImages";
import { sortAsanasByCardOrder, sortAsanasByName } from "../lib/asanaOrder";
import { haptics } from "../lib/haptics";
import { AsanaCategory } from "../types/asana";
import { Button } from "./ui/Button";
import { LoadingDots } from "./ui/LoadingDots";
import { SearchBar } from "./ui/SearchBar";

interface AsanaSearchModalProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (asanas: Asana[]) => void;
  /** 이미 담아 둔 아사나. 목록에 "담음"으로 보이고 다시 고를 수는 없다 */
  selectedAsanas: Asana[];
  /** true 면 한 장만 고른다. 누르는 즉시 선택되고 닫힌다 (오늘의 카드 고르기) */
  single?: boolean;
  /** 담을 수 있는 전체 개수 (이미 담은 것 포함) */
  max?: number;
}

const COLS = 3;
const PAD = 16;
const GAP = 8;
const CELL_W = Math.floor((Dimensions.get("window").width - PAD * 2 - GAP * (COLS - 1)) / COLS);
const CELL_H = Math.round(CELL_W * 1.32);

// 아사나 고르기 창: 3열 그리드에서 눌러 고른다 (새 시퀀스 화면과 같은 방식).
// 여러 개를 고를 때는 아래 버튼으로 한꺼번에 담고, single 이면 누르는 즉시 닫힌다.
export default function AsanaSearchModal({
  visible,
  onClose,
  onSelect,
  selectedAsanas,
  single = false,
  max = 20,
}: AsanaSearchModalProps) {
  const insets = useSafeAreaInsets();
  // 앱이 이미 받아 둔 아사나 목록을 쓴다 (열 때마다 새로 받지 않는다)
  const { data: allAsanas = [], isLoading } = useAllAsanasForFeed();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<AsanaCategory | "ALL">("ALL");
  const [picked, setPicked] = useState<Asana[]>([]);
  const [limitHit, setLimitHit] = useState(false);

  // 창을 열 때마다 처음 상태로
  useEffect(() => {
    if (visible) {
      setQuery("");
      setCategory("ALL");
      setPicked([]);
      setLimitHit(false);
    }
  }, [visible]);

  // 이미 담은 아사나의 id (부모가 매번 새 배열을 넘겨도 내용이 같으면 같은 값)
  const ownedKey = selectedAsanas.map((a) => a.id).join(",");
  const owned = useMemo(() => new Set(ownedKey ? ownedKey.split(",") : []), [ownedKey]);

  const list = useMemo(() => {
    const seen = new Set<string>();
    const unique = (allAsanas as Asana[]).filter((a) => (seen.has(a.id) ? false : (seen.add(a.id), true)));
    const byCat = category === "ALL" ? unique : unique.filter((a) => a.category_key === category);
    const q = query.trim();
    // 이름으로 찾을 때는 가나다순, 아니면 카드 번호 순서
    return q ? sortAsanasByName(filterAsanasByQuery(byCat, q)) : sortAsanasByCardOrder(byCat);
  }, [allAsanas, category, query]);

  const total = owned.size + picked.length;
  const order = useMemo(() => new Map(picked.map((a, i) => [a.id, i + 1])), [picked]);

  const toggle = (asana: Asana) => {
    if (single) {
      haptics.light();
      onSelect([asana]);
      onClose();
      return;
    }
    if (owned.has(asana.id)) return;
    if (order.has(asana.id)) {
      setPicked((prev) => prev.filter((a) => a.id !== asana.id));
      setLimitHit(false);
      return;
    }
    if (total >= max) {
      setLimitHit(true);
      return;
    }
    haptics.light();
    setPicked((prev) => [...prev, asana]);
  };

  const confirm = () => {
    if (picked.length === 0) return;
    onSelect(picked);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.container}>
        {/* 머리줄: 취소, 제목, 담은 수 */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <Text style={styles.cancel}>취소</Text>
          </TouchableOpacity>
          <Text style={styles.title}>{single ? "카드 고르기" : "아사나 고르기"}</Text>
          <Text style={[styles.count, limitHit && { color: COLORS.error }]}>
            {single ? "" : `${total}/${max}`}
          </Text>
        </View>

        <View style={styles.search}>
          <SearchBar value={query} onChangeText={setQuery} placeholder="아사나 이름 검색 (한글/영문)" />
        </View>

        {/* 분류: 하나만 고른다. 새 시퀀스 화면과 같은 칩 */}
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Chip label="전체" color={COLORS.textSecondary} active={category === "ALL"} onPress={() => setCategory("ALL")} />
            {CATEGORY_ORDER.map((c) => (
              <Chip
                key={c}
                label={CATEGORIES[c].label}
                color={CATEGORIES[c].color}
                active={category === c}
                onPress={() => setCategory(c)}
              />
            ))}
          </ScrollView>
        </View>

        {limitHit ? (
          <Text style={styles.limit}>한 번에 {max}개까지 담을 수 있어요.</Text>
        ) : null}

        <View style={styles.results}>
          {isLoading ? (
            <View style={styles.center}>
              <LoadingDots />
            </View>
          ) : list.length === 0 ? (
            <View style={styles.center}>
              <Ionicons name="search" size={26} color={COLORS.textMuted} />
              <Text style={styles.emptyText}>
                {query.trim() ? `"${query.trim()}"에 맞는 아사나가 없어요` : "이 분류에는 아사나가 없어요"}
              </Text>
            </View>
          ) : (
            <FlatList
              data={list}
              keyExtractor={(a) => a.id}
              numColumns={COLS}
              columnWrapperStyle={{ gap: GAP }}
              contentContainerStyle={styles.grid}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              initialNumToRender={15}
              windowSize={7}
              renderItem={({ item }) => (
                <Cell
                  asana={item}
                  owned={owned.has(item.id)}
                  order={order.get(item.id) ?? 0}
                  onPress={() => toggle(item)}
                />
              )}
            />
          )}
        </View>

        {/* 여러 개 고를 때만: 아래에 고정된 담기 버튼 */}
        {single ? null : (
          <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 12) + 4 }]}>
            <Button
              title={picked.length > 0 ? `${picked.length}개 담기` : "아사나를 골라 주세요"}
              size="large"
              disabled={picked.length === 0}
              onPress={confirm}
              style={{ flex: 1 }}
            />
          </View>
        )}
      </View>
    </Modal>
  );
}

function Chip({
  label,
  color,
  active,
  onPress,
}: {
  label: string;
  color: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.chip, active && { backgroundColor: color, borderColor: color }]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Text style={[styles.chipText, active && { color: COLORS.white, fontFamily: FONT.sansBold }]}>{label}</Text>
    </TouchableOpacity>
  );
}

function Cell({
  asana,
  owned,
  order,
  onPress,
}: {
  asana: Asana;
  /** 이미 담아 둔 아사나 */
  owned: boolean;
  /** 이번에 고른 순서. 고르지 않았으면 0 */
  order: number;
  onPress: () => void;
}) {
  const src = getAsanaThumbnailSource(asana.image_number);
  const cat = asana.category_key ? CATEGORIES[asana.category_key as AsanaCategory] : null;
  return (
    <Pressable
      onPress={onPress}
      disabled={owned}
      style={({ pressed }) => [
        styles.cell,
        order > 0 && styles.cellOn,
        owned && { opacity: 0.45 },
        pressed && { opacity: 0.7 },
      ]}
    >
      {cat ? (
        <View style={[styles.cellCat, { backgroundColor: cat.color }]}>
          <Text style={styles.cellCatText} numberOfLines={1}>
            {cat.label}
          </Text>
        </View>
      ) : null}
      {owned ? (
        <View style={styles.cellBadge}>
          <Ionicons name="checkmark" size={12} color="#F5F0E8" />
        </View>
      ) : order > 0 ? (
        <View style={styles.cellBadge}>
          <Text style={styles.cellBadgeText}>{order}</Text>
        </View>
      ) : null}
      {src ? (
        <Image source={src} style={styles.cellImg} contentFit="contain" />
      ) : (
        <View style={[styles.cellImg, styles.center]}>
          <Text style={styles.cellFallback}>{asana.sanskrit_name_kr.charAt(0)}</Text>
        </View>
      )}
      <Text style={styles.cellName} numberOfLines={1}>
        {asana.sanskrit_name_kr}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: PAD,
    paddingTop: 18,
    paddingBottom: 12,
  },
  cancel: { color: COLORS.textSecondary, fontSize: 15, fontFamily: FONT.sans, minWidth: 52 },
  title: { color: COLORS.text, fontSize: 17, fontFamily: FONT.sansSemiBold },
  count: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontFamily: FONT.sansSemiBold,
    minWidth: 52,
    textAlign: "right",
  },
  search: { paddingHorizontal: PAD, paddingBottom: 8 },
  chips: { paddingHorizontal: PAD, paddingBottom: 4 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    marginRight: 8,
  },
  chipText: { color: COLORS.text, fontSize: 13, fontFamily: FONT.sansRegular },
  limit: {
    color: COLORS.error,
    fontSize: 12,
    fontFamily: FONT.sansRegular,
    paddingHorizontal: PAD,
    paddingTop: 6,
  },
  results: { flex: 1, paddingTop: 8 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8 },
  emptyText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontFamily: FONT.sansRegular,
    textAlign: "center",
    paddingHorizontal: 32,
  },
  grid: { paddingHorizontal: PAD, paddingBottom: 16, gap: GAP },
  cell: {
    width: CELL_W,
    height: CELL_H,
    borderRadius: 14,
    backgroundColor: "#F5F0E8",
    padding: 8,
    paddingTop: 28,
    // 골랐을 때 테두리가 생겨도 크기가 변하지 않게 늘 같은 굵기로 둔다
    borderWidth: 2,
    borderColor: "transparent",
  },
  cellOn: { borderColor: COLORS.primary },
  cellCat: {
    position: "absolute",
    top: 6,
    left: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 6,
    zIndex: 2,
  },
  cellCatText: { color: COLORS.white, fontSize: 9, fontFamily: FONT.sansBold },
  cellBadge: {
    position: "absolute",
    top: 5,
    right: 5,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: "#2D2421",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  cellBadgeText: { color: "#F5F0E8", fontSize: 11, fontFamily: FONT.sansBold },
  cellImg: { flex: 1, width: "100%" },
  cellFallback: { color: "#2D2421", fontSize: 24, fontFamily: FONT.sansSemiBold },
  cellName: {
    color: "#2D2421",
    fontSize: 11,
    fontFamily: FONT.sansSemiBold,
    textAlign: "center",
    marginTop: 4,
  },
  bottom: {
    flexDirection: "row",
    paddingHorizontal: PAD,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
});
