import { Ionicons } from "@expo/vector-icons";
import { RouteProp, useNavigation, usePreventRemove, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Image } from "expo-image";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Dimensions,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import DraggableFlatList, {
  RenderItemParams,
  ScaleDecorator,
} from "react-native-draggable-flatlist";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaView } from "react-native-safe-area-context";
import { PasteSequenceSheet } from "../../components/routine/PasteSequenceSheet";
import { Button } from "../../components/ui/Button";
import { RenameDialog } from "../../components/ui/RenameDialog";
import { SearchBar } from "../../components/ui/SearchBar";
import { COLORS } from "../../constants/Colors";
import { CATEGORIES } from "../../constants/categories";
import { useAuth } from "../../hooks/useAuth";
import { useAllAsanasForFeed } from "../../hooks/useAsanas";
import { getAsanaThumbnailSource } from "../../lib/asanaImages";
import type { Asana } from "../../lib/api/asanas";
import { teacherApi } from "../../lib/api/teacher";
import { RootStackParamList } from "../../navigation/types";
import type { AsanaCategory } from "../../types/asana";
import { FONT } from "../../constants/Typography";
import { LoadingDots } from "../../components/ui/LoadingDots";
import { haptics } from "../../lib/haptics";

type Nav = NativeStackNavigationProp<RootStackParamList>;
type R = RouteProp<RootStackParamList, "TeacherRoutineCreate">;

const { width: SCREEN_W } = Dimensions.get("window");
const CARD_W = Math.round(SCREEN_W * 0.62);
const CARD_H = Math.round(CARD_W * 1.45);
const SLOT_SIZE = 82;
const SIDE_PAD = (SCREEN_W - CARD_W) / 2;

type HistoryEntry = { items: Asana[] };

export default function TeacherRoutineCreateScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<R>();
  const editRoutineId = route.params?.routineId ?? null;
  // 학생이 만든/편집한 경우 발행 후 수련생 상세(뷰어)로 돌아간다.
  const origin = route.params?.origin ?? "teacher";
  const { user } = useAuth();
  const { data: asanas = [], isLoading } = useAllAsanasForFeed();

  const [title, setTitle] = useState("");
  const [items, setItems] = useState<Asana[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([{ items: [] }]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const [activeCategory, setActiveCategory] = useState<AsanaCategory | "ALL">(
    "ALL",
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [centerIndex, setCenterIndex] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftId, setDraftId] = useState<string | null>(editRoutineId);
  const [pasteOpen, setPasteOpen] = useState(false);
  // 카드 높이는 남는 공간에 맞춘다 (기기마다 위아래 빈 곳이 생기지 않게)
  const [cardH, setCardH] = useState(CARD_H);
  // 이름은 저장할 때 묻는다. 무엇을 하려다 물었는지 기억해 둔다.
  const [nameFor, setNameFor] = useState<"save" | "draft" | "rename" | null>(null);
  const [visibility, setVisibility] = useState<"private" | "public">("public");

  // 편집 모드: 기존 시퀀스 로드해서 초기값으로 설정
  useEffect(() => {
    if (!editRoutineId) return;
    let mounted = true;
    (async () => {
      try {
        const { routine, items: rItems } =
          await teacherApi.getRoutine(editRoutineId);
        if (!mounted) return;
        setTitle(routine.title);
        setVisibility(
          (routine as any).visibility === "public" ? "public" : "private",
        );
        const loaded: Asana[] = rItems.map((it: any) => ({
          ...(it.asanas as any),
        }));
        setItems(loaded);
        setHistory([{ items: loaded }]);
        setHistoryIdx(0);
        markSaved(
          routine.title,
          loaded,
          (routine as any).visibility === "public" ? "public" : "private",
        );
      } catch (e) {
        console.warn("[routine-create] load existing failed", e);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [editRoutineId]);

  // 바뀐 내용이 있는지: 처음(또는 마지막으로 저장한) 상태와 비교한다
  const snapshot = (t: string, list: Asana[], v: string) =>
    JSON.stringify([t.trim(), list.map((a) => a.id), v]);
  const savedRef = useRef(snapshot("", [], "public"));
  const leavingRef = useRef(false);
  const [savedTick, setSavedTick] = useState(0);
  const markSaved = (t: string, list: Asana[], v: string) => {
    savedRef.current = snapshot(t, list, v);
    setSavedTick((n) => n + 1);
  };

  const listRef = useRef<FlatList<Asana>>(null);
  const slotsRef = useRef<ScrollView>(null);

  // 카드 번호순으로 고정 (들어올 때마다 순서가 바뀌면 찾기 어렵다)
  const orderedAsanas = useMemo(
    () =>
      [...asanas].sort(
        (x, y) => Number(x.image_number ?? 9999) - Number(y.image_number ?? 9999),
      ),
    [asanas],
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let pool = orderedAsanas;
    if (activeCategory !== "ALL") {
      pool = pool.filter((a) => a.category_key === activeCategory);
    }
    if (q.length === 0) return pool;
    return pool.filter((a) => {
      const kr = (a.sanskrit_name_kr ?? "").toLowerCase();
      const en = (a.sanskrit_name_en ?? "").toLowerCase();
      return kr.includes(q) || en.includes(q);
    });
  }, [orderedAsanas, activeCategory, searchQuery]);

  // Reset carousel when filter or search changes
  useEffect(() => {
    setCenterIndex(0);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [activeCategory, searchQuery]);

  const pushHistory = useCallback(
    (next: Asana[]) => {
      const newHistory = history.slice(0, historyIdx + 1);
      newHistory.push({ items: next });
      setHistory(newHistory);
      setHistoryIdx(newHistory.length - 1);
    },
    [history, historyIdx],
  );

  const addAsana = useCallback(
    (a: Asana) => {
      haptics.light();
      const next = [...items, a];
      setItems(next);
      pushHistory(next);
      // Scroll slots to end
      setTimeout(() => {
        slotsRef.current?.scrollToEnd({ animated: true });
      }, 50);
    },
    [items, pushHistory],
  );

  const addManyAsanas = useCallback(
    (list: Asana[]) => {
      if (list.length === 0) return;
      const next = [...items, ...list];
      setItems(next);
      pushHistory(next);
      setTimeout(() => {
        slotsRef.current?.scrollToEnd({ animated: true });
      }, 50);
    },
    [items, pushHistory],
  );

  const removeAt = useCallback(
    (idx: number) => {
      const next = items.filter((_, i) => i !== idx);
      setItems(next);
      pushHistory(next);
    },
    [items, pushHistory],
  );

  const undo = useCallback(() => {
    if (historyIdx === 0) return;
    const newIdx = historyIdx - 1;
    setHistoryIdx(newIdx);
    setItems(history[newIdx].items);
  }, [history, historyIdx]);

  const redo = useCallback(() => {
    if (historyIdx >= history.length - 1) return;
    const newIdx = historyIdx + 1;
    setHistoryIdx(newIdx);
    setItems(history[newIdx].items);
  }, [history, historyIdx]);

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const x = e.nativeEvent.contentOffset.x;
      const idx = Math.round(x / (CARD_W + 12));
      if (idx !== centerIndex) setCenterIndex(idx);
    },
    [centerIndex],
  );

  const addedCount = useMemo(() => {
    const m = new Map<string, number>();
    items.forEach((a) => m.set(a.id, (m.get(a.id) ?? 0) + 1));
    return m;
  }, [items]);

  const dirty = useMemo(
    () => snapshot(title, items, visibility) !== savedRef.current,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [title, items, visibility, savedTick],
  );

  const canSubmit = items.length > 0 && !submitting;
  const canDraft = items.length > 0 && !savingDraft && !submitting;

  // isDraft=true → 임시저장(목록 숨김), false → 발행(목록 노출)
  const persist = async (isDraft: boolean, name: string = title) => {
    if (!user?.id) throw new Error("로그인이 필요해요");
    const itemRows = items.map((a) => ({ asana_id: a.id }));
    if (draftId) {
      await teacherApi.updateRoutine(draftId, {
        title: name.trim(),
        visibility,
        is_draft: isDraft,
      });
      await teacherApi.replaceRoutineItems(draftId, itemRows);
      return draftId;
    }
    const created = await teacherApi.createRoutine(
      {
        teacher_id: user.id,
        title: name.trim(),
        description: null,
        visibility,
        is_draft: isDraft,
      },
      itemRows,
    );
    setDraftId(created.id);
    return created.id;
  };

  const handleSaveDraft = async (name: string = title) => {
    if (!canDraft) return;
    if (name.trim().length === 0) {
      setNameFor("draft");
      return;
    }
    setSavingDraft(true);
    try {
      await persist(true, name);
      markSaved(name, items, visibility);
      Alert.alert("임시저장 완료", "임시저장함에 보관했어요. 목록에는 보이지 않아요.", [
        { text: "계속 편집", style: "cancel" },
        { text: "닫기", onPress: () => navigation.goBack() },
      ]);
    } catch (e: any) {
      Alert.alert("임시저장 실패", e?.message ?? "잠시 후 다시 시도해 주세요.");
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSave = async (name: string) => {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const id = await persist(false, name);
      leavingRef.current = true;
      if (origin === "student") {
        navigation.replace("StudentRoutineDetail", { routineId: id });
      } else {
        navigation.replace("TeacherRoutineDetail", { routineId: id });
      }
    } catch (e: any) {
      Alert.alert("저장 실패", e?.message ?? "잠시 후 다시 시도해 주세요.");
      leavingRef.current = false;
    } finally {
      setSubmitting(false);
    }
  };

  // 바뀐 내용이 있으면 나가기 전에 묻는다 (뒤로 버튼, 스와이프 모두)
  usePreventRemove(dirty, ({ data }) => {
    // 저장을 마치고 나가는 중이면 묻지 않는다
    if (leavingRef.current) {
      navigation.dispatch(data.action);
      return;
    }
    const leave = () => {
      leavingRef.current = true;
      navigation.dispatch(data.action);
    };
    Alert.alert("저장하지 않고 나갈까요?", "지금까지 담은 내용이 사라져요.", [
      { text: "계속 만들기", style: "cancel" },
      ...(items.length > 0
        ? [
            {
              text: "임시저장하고 나가기",
              onPress: async () => {
                try {
                  await persist(true, title.trim() || "이름 없는 시퀀스");
                  leave();
                } catch (e: any) {
                  Alert.alert("임시저장 실패", e?.message ?? "잠시 후 다시 시도해 주세요.");
                }
              },
            },
          ]
        : []),
      { text: "나가기", style: "destructive" as const, onPress: leave },
    ]);
  });

  const noUndo = historyIdx === 0;
  const noRedo = historyIdx >= history.length - 1;
  const saveLabel =
    items.length === 0
      ? "아사나를 추가해 주세요"
      : `저장 (${items.length})`;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
          <Ionicons name="chevron-back" size={26} color={COLORS.text} />
        </TouchableOpacity>

        {/* 이름은 저장할 때 묻는다. 여기서는 보여 주기만 하고, 누르면 바꿀 수 있다 */}
        <TouchableOpacity
          style={styles.titleWrap}
          onPress={() => setNameFor("rename")}
          activeOpacity={0.7}
        >
          <Text style={styles.titleText} numberOfLines={1}>
            {title.trim() || (editRoutineId ? "시퀀스" : "새 시퀀스")}
          </Text>
        </TouchableOpacity>

        {history.length > 1 ? (
          <View style={styles.iconGroup}>
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={undo}
              disabled={noUndo}
              accessibilityLabel="되돌리기"
            >
              <Ionicons
                name="arrow-undo-outline"
                size={22}
                color={COLORS.text}
                style={noUndo && { opacity: 0.3 }}
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={redo}
              disabled={noRedo}
              accessibilityLabel="다시 하기"
            >
              <Ionicons
                name="arrow-redo-outline"
                size={22}
                color={COLORS.text}
                style={noRedo && { opacity: 0.3 }}
              />
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      {/* Search */}
      <View style={[styles.searchWrap, styles.searchRow]}>
        <View style={{ flex: 1 }}>
          <SearchBar
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="아사나 이름 검색 (한글/영문)"
          />
        </View>
        <TouchableOpacity
          style={styles.pasteBtn}
          onPress={() => setPasteOpen(true)}
          activeOpacity={0.85}
          accessibilityLabel="시퀀스 붙여넣기"
        >
          <Ionicons name="clipboard-outline" size={20} color={COLORS.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* Filter chips */}
      <View style={styles.chipsRowWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filtersScroll}
        >
          <FilterChip
            label="전체"
            color={COLORS.textSecondary}
            active={activeCategory === "ALL"}
            onPress={() => setActiveCategory("ALL")}
          />
          {(Object.keys(CATEGORIES) as AsanaCategory[]).map((cat) => (
            <FilterChip
              key={cat}
              label={CATEGORIES[cat].label}
              color={CATEGORIES[cat].color}
              active={activeCategory === cat}
              onPress={() => setActiveCategory(cat)}
            />
          ))}
        </ScrollView>
      </View>

      {/* Carousel */}
      <View
        style={styles.carouselWrap}
        onLayout={(e) => {
          const h = Math.round(e.nativeEvent.layout.height) - 16;
          if (h > 200 && Math.abs(h - cardH) > 1) setCardH(h);
        }}
      >
        {isLoading ? (
          <LoadingDots />
        ) : filtered.length === 0 ? (
          <View style={styles.noResults}>
            <Ionicons name="search" size={28} color={COLORS.textMuted} />
            <Text style={styles.noResultsText}>
              {searchQuery.trim().length > 0
                ? `"${searchQuery}" 에 해당하는 아사나가 없어요`
                : "이 카테고리에 아사나가 없어요"}
            </Text>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={filtered}
            keyExtractor={(a) => a.id}
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={CARD_W + 12}
            decelerationRate="fast"
            contentContainerStyle={{ paddingHorizontal: SIDE_PAD }}
            ItemSeparatorComponent={() => <View style={{ width: 12 }} />}
            onScroll={handleScroll}
            scrollEventThrottle={16}
            renderItem={({ item, index }) => (
              <AsanaCarouselCard
                asana={item}
                isCenter={index === centerIndex}
                added={addedCount.get(item.id) ?? 0}
                height={cardH}
                onPress={() => addAsana(item)}
              />
            )}
          />
        )}
      </View>

      {/* Sequence slots (drag to reorder, long-press) */}
      <View style={styles.slotsWrap}>
        <View style={styles.slotsHeader}>
          <Text style={styles.slotsLabel}>
            시퀀스{items.length > 0 ? ` ${items.length}` : ""}
          </Text>
          {items.length > 1 ? (
            <Text style={styles.slotsHint}>꾹 눌러서 순서 바꾸기</Text>
          ) : null}
        </View>
        <GestureHandlerRootView style={{ height: SLOT_SIZE + 24 }}>
          <DraggableFlatList
            ref={slotsRef as any}
            data={items}
            horizontal
            keyExtractor={(a, idx) => `${a.id}-${idx}`}
            contentContainerStyle={styles.slotsContent}
            showsHorizontalScrollIndicator={false}
            onDragBegin={() => {
              // 햅틱은 라이브러리가 자체 제공하지 않아서 여기서
            }}
            onDragEnd={({ data }) => {
              setItems(data);
              pushHistory(data);
            }}
            ItemSeparatorComponent={() => (
              <View style={styles.slotArrowWrap}>
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={COLORS.text}
                />
              </View>
            )}
            ListFooterComponent={
              items.length === 0 ? (
                <View style={styles.slotEmpty}>
                  <Text style={styles.slotEmptyText}>
                    위 카드를 누르면 여기에 순서대로 담겨요
                  </Text>
                </View>
              ) : null
            }
            renderItem={({ item, drag, isActive, getIndex }: RenderItemParams<Asana>) => {
              const idx = getIndex() ?? 0;
              const cat = item.category_key
                ? CATEGORIES[item.category_key as AsanaCategory]
                : null;
              return (
                <ScaleDecorator>
                  <Pressable
                    onLongPress={drag}
                    delayLongPress={150}
                    disabled={isActive}
                    style={[styles.slot, isActive && { opacity: 0.85 }]}
                  >
                    {cat ? (
                      <View
                        style={[
                          styles.slotCatBadge,
                          { backgroundColor: cat.color },
                        ]}
                      >
                        <Text
                          style={styles.slotCatBadgeText}
                          numberOfLines={1}
                        >
                          {cat.label}
                        </Text>
                      </View>
                    ) : null}
                    <View style={styles.slotImgWrap}>
                      <SlotImage asana={item} />
                    </View>
                    <View style={styles.slotFooter}>
                      <Text style={styles.slotName} numberOfLines={1}>
                        {item.sanskrit_name_kr}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => removeAt(idx)}
                      style={styles.slotDelete}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons name="close" size={14} color={COLORS.white} />
                    </TouchableOpacity>
                  </Pressable>
                </ScaleDecorator>
              );
            }}
          />
        </GestureHandlerRootView>
      </View>

      {/* Bottom action buttons */}
      <View style={styles.actionRow}>
        <Button
          title="임시저장"
          variant="secondary"
          size="large"
          onPress={() => handleSaveDraft()}
          disabled={!canDraft}
          loading={savingDraft}
          style={{ flex: 1 }}
        />
        <Button
          title={saveLabel}
          variant="primary"
          size="large"
          onPress={() => setNameFor("save")}
          disabled={!canSubmit}
          loading={submitting}
          style={{ flex: 1.4 }}
        />
      </View>

      <RenameDialog
        visible={nameFor !== null}
        title="시퀀스 이름"
        placeholder="예: 아침 20분 수리야나마스카라"
        initialValue={title}
        maxLength={30}
        saveLabel={
          nameFor === "rename"
            ? "확인"
            : nameFor === "draft"
              ? "임시저장"
              : visibility === "public"
                ? "공개로 저장"
                : "저장"
        }
        onCancel={() => setNameFor(null)}
        onSubmit={(value) => {
          const name = value.trim();
          if (name.length === 0) return;
          const action = nameFor;
          setNameFor(null);
          setTitle(name);
          if (action === "save") handleSave(name);
          else if (action === "draft") handleSaveDraft(name);
        }}
      >
        <View style={styles.visRow}>
          <Text style={styles.visLabel}>공개 범위</Text>
          <View style={styles.segmented}>
            <TouchableOpacity
              style={[styles.segBtn, visibility === "private" && styles.segBtnOn]}
              onPress={() => setVisibility("private")}
              activeOpacity={0.85}
            >
              <Ionicons
                name="lock-closed"
                size={13}
                color={
                  visibility === "private" ? COLORS.accent : COLORS.textSecondary
                }
              />
              <Text
                style={[
                  styles.segText,
                  visibility === "private" && styles.segTextOn,
                ]}
              >
                비공개
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.segBtn, visibility === "public" && styles.segBtnOn]}
              onPress={() => setVisibility("public")}
              activeOpacity={0.85}
            >
              <Ionicons
                name="earth"
                size={13}
                color={
                  visibility === "public" ? COLORS.accent : COLORS.textSecondary
                }
              />
              <Text
                style={[
                  styles.segText,
                  visibility === "public" && styles.segTextOn,
                ]}
              >
                공개
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </RenameDialog>

      <PasteSequenceSheet
        visible={pasteOpen}
        onClose={() => setPasteOpen(false)}
        asanas={asanas}
        onConfirm={addManyAsanas}
      />
    </SafeAreaView>
  );
}

function SlotImage({ asana }: { asana: Asana }) {
  const src = getAsanaThumbnailSource(asana.image_number);
  if (!src) {
    return (
      <View style={styles.slotFallback}>
        <Text style={styles.slotFallbackText}>
          {asana.sanskrit_name_kr.charAt(0)}
        </Text>
      </View>
    );
  }
  return <Image source={src} style={styles.slotImg} contentFit="contain" />;
}

function AsanaCarouselCard({
  asana,
  isCenter,
  added,
  height,
  onPress,
}: {
  asana: Asana;
  isCenter: boolean;
  added: number;
  height: number;
  onPress: () => void;
}) {
  const src = getAsanaThumbnailSource(asana.image_number);
  const cat = asana.category_key
    ? CATEGORIES[asana.category_key as AsanaCategory]
    : null;

  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.card,
        {
          width: CARD_W,
          height,
          transform: [{ scale: isCenter ? 1 : 0.9 }],
          opacity: isCenter ? 1 : 0.55,
        },
      ]}
    >
      {cat ? (
        <View style={[styles.cardBadge, { backgroundColor: cat.color }]}>
          <Text style={styles.cardBadgeText}>{cat.label}</Text>
        </View>
      ) : null}
      {added > 0 ? (
        <View style={styles.cardAdded}>
          <Ionicons name="checkmark" size={12} color={COLORS.white} />
          <Text style={styles.cardAddedText}>{added > 1 ? `${added}번 담음` : "담음"}</Text>
        </View>
      ) : null}
      {src ? (
        <Image source={src} style={styles.cardImg} contentFit="contain" />
      ) : (
        <View style={styles.cardImg}>
          <Text style={styles.cardFallbackText}>
            {asana.sanskrit_name_kr.charAt(0)}
          </Text>
        </View>
      )}
      <View style={styles.cardFooter}>
        <Text style={styles.cardName} numberOfLines={1}>
          {asana.sanskrit_name_kr}
        </Text>
        <Text style={styles.cardSub} numberOfLines={1}>
          {asana.sanskrit_name_en}
        </Text>
        <View style={styles.cardAddBtn}>
          <Ionicons name="add" size={16} color="#F5F0E8" />
          <Text style={styles.cardAddBtnText}>{added > 0 ? "한 번 더 추가" : "추가"}</Text>
        </View>
      </View>
    </Pressable>
  );
}

function FilterChip({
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
      style={[
        styles.chip,
        active && { backgroundColor: color, borderColor: color },
      ]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Text
        style={[styles.chipText, active && { color: COLORS.white, fontFamily: FONT.sansBold }]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  backGlyph: {
    color: COLORS.text,
    fontSize: 36,
    fontFamily: FONT.sansRegular,
    lineHeight: 36,
    marginTop: -4,
  },
  iconGroup: { flexDirection: "row" },
  titleWrap: { flex: 1, height: 44, justifyContent: "center" },
  titleText: { color: COLORS.text, fontSize: 17, fontFamily: FONT.sansSemiBold },
  slotsWrap: {
    paddingTop: 4,
    paddingBottom: 0,
  },
  slotsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  slotsLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontFamily: FONT.sansBold,
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  slotsHint: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontFamily: FONT.sansRegular,
    fontStyle: "italic",
  },
  slotsContent: { paddingHorizontal: 16 },
  slotArrowWrap: {
    width: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  slot: {
    width: SLOT_SIZE,
    height: SLOT_SIZE,
    borderRadius: 12,
    backgroundColor: "#F5F0E8",
    position: "relative",
    overflow: "visible",
    padding: 6,
  },
  slotEmpty: {
    width: SCREEN_W - 32,
    height: SLOT_SIZE,
    borderRadius: 12,
    borderStyle: "dashed",
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },
  slotEmptyText: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONT.sansRegular },
  slotImgWrap: {
    flex: 1,
    width: "100%",
    marginTop: 12,
  },
  slotImg: {
    width: "100%",
    height: "100%",
  },
  slotFallback: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  slotFallbackText: { color: "#2D2421", fontSize: 24, fontFamily: FONT.sansSemiBold },
  slotFooter: {
    alignItems: "center",
    paddingTop: 2,
  },
  slotName: {
    color: "#2D2421",
    fontSize: 9,
    fontFamily: FONT.sansBold,
    paddingHorizontal: 2,
  },
  slotCatBadge: {
    position: "absolute",
    top: 4,
    left: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    maxWidth: 56,
    zIndex: 2,
  },
  slotCatBadgeText: {
    color: COLORS.white,
    fontSize: 9,
    fontFamily: FONT.sansBold,
  },
  slotDelete: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 3,
  },
  searchWrap: {
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  pasteBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
  },
  carouselWrap: { flex: 1, justifyContent: "center", paddingVertical: 8 },
  chipsRowWrap: { paddingBottom: 4 },
  noResults: {
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 32,
  },
  noResultsText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontFamily: FONT.sansRegular,
    textAlign: "center",
  },
  card: {
    backgroundColor: "#F5F0E8",  // 따뜻한 베이지 (요가 매트 톤)
    borderRadius: 24,
    overflow: "hidden",
    padding: 16,
  },
  cardBadge: {
    position: "absolute",
    top: 14,
    left: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    zIndex: 2,
  },
  cardBadgeText: { color: COLORS.white, fontSize: 11, fontFamily: FONT.sansBold },
  cardImg: { flex: 1, width: "100%" },
  cardFallbackText: {
    color: COLORS.text,
    fontSize: 48,
    fontFamily: FONT.sansRegular,
    textAlign: "center",
    marginTop: 60,
  },
  cardAdded: {
    position: "absolute",
    top: 14,
    right: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: "rgba(45, 36, 33, 0.85)",
    zIndex: 2,
  },
  cardAddedText: { color: COLORS.white, fontSize: 11, fontFamily: FONT.sansBold },
  cardAddBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 12,
    paddingHorizontal: 16,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#2D2421",
  },
  cardAddBtnText: { color: "#F5F0E8", fontSize: 13, fontFamily: FONT.sansBold },
  cardFooter: {
    paddingTop: 12,
    alignItems: "center",
  },
  cardName: { color: "#2D2421", fontSize: 17, fontWeight: "500", fontFamily: "Georgia" },
  cardSub: {
    color: "#7B6F65",
    fontSize: 11,
    marginTop: 4,
    letterSpacing: 1.2,
    textTransform: "uppercase",
    fontFamily: FONT.sansSemiBold,
  },
  bottomBar: { paddingVertical: 8, paddingBottom: 12 },
  filtersScroll: { paddingHorizontal: 16, gap: 8 },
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
  visRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 14,
    paddingBottom: 14,
  },
  visLabel: { color: COLORS.textSecondary, fontSize: 13, fontFamily: FONT.sansSemiBold },
  segmented: {
    flexDirection: "row",
    backgroundColor: COLORS.surface,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 2,
  },
  segBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  segBtnOn: { backgroundColor: "rgba(255, 255, 255, 0.08)" },
  segText: { color: COLORS.textSecondary, fontSize: 12, fontFamily: FONT.sansBold },
  segTextOn: { color: COLORS.accent },
  actionRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
  },
});
