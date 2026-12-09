import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Reanimated from "react-native-reanimated";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { FONT, TEXT } from "../../constants/Typography";
import { worryApi, type WorryPost } from "../../lib/api/worry";
import { timeAgo } from "../../lib/utils/date";
import { RootStackParamList } from "../../navigation/types";
import { EmptyState } from "../ui/EmptyState";
import { FabButton } from "../ui/FabButton";
import { FilterChip } from "../ui/FilterChip";

type Nav = NativeStackNavigationProp<RootStackParamList>;

// 함께 나누기: 익명 고민 목록. 모두의 고민 / 내 고민.
// topInset, bottomInset: 요가톡 탭의 윗부분과 탭 바에 가리지 않게 띄우는 값
// onScroll: 탭의 윗부분과 탭 바를 스크롤에 맞춰 접는 처리기 (useCollapsingTop)
export function WorryBoard({
  topInset = 0,
  bottomInset = 0,
  onScroll,
}: {
  topInset?: number;
  bottomInset?: number;
  onScroll?: React.ComponentProps<typeof Reanimated.FlatList>["onScroll"];
} = {}) {
  const navigation = useNavigation<Nav>();
  const [scope, setScope] = useState<"all" | "mine">("all");
  const [posts, setPosts] = useState<WorryPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [more, setMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(
    async (mode: "first" | "refresh") => {
      if (mode === "refresh") setRefreshing(true);
      try {
        const list = await worryApi.listPosts({ mine: scope === "mine" });
        setPosts(list);
        setMore(list.length >= 20);
      } catch {
        // 목록을 못 읽으면 빈 화면으로 둔다 (아래로 당겨 다시 읽기)
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [scope],
  );

  // 글을 쓰거나 댓글을 달고 돌아오면 새로 읽는다
  useFocusEffect(
    useCallback(() => {
      load("first");
    }, [load]),
  );

  const pick = (v: "all" | "mine") => {
    if (v === scope) return;
    setScope(v);
    setPosts([]);
    setLoading(true);
  };

  const loadMore = async () => {
    if (!more || loadingMore || posts.length === 0) return;
    setLoadingMore(true);
    try {
      const list = await worryApi.listPosts({
        mine: scope === "mine",
        before: posts[posts.length - 1].created_at,
      });
      setPosts((prev) => [...prev, ...list]);
      setMore(list.length >= 20);
    } catch {
      setMore(false);
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Reanimated.FlatList
        onScroll={onScroll}
        scrollEventThrottle={16}
        data={posts}
        keyExtractor={(p) => p.id}
        contentContainerStyle={[
          styles.list,
          { paddingTop: SPACING.sm + topInset, paddingBottom: 96 + bottomInset },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load("refresh")}
            tintColor={COLORS.textSecondary}
          />
        }
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={
          <View style={styles.header}>
            <FilterChip label="모두의 고민" active={scope === "all"} onPress={() => pick("all")} />
            <FilterChip label="내 고민" active={scope === "mine"} onPress={() => pick("mine")} />
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator style={{ marginTop: SPACING.xl }} color={COLORS.textSecondary} />
          ) : (
            <EmptyState
              icon="🌱"
              title={scope === "mine" ? "아직 올린 고민이 없어요" : "아직 올라온 고민이 없어요"}
              description={"이름 없이 고민을 나누고,\n다른 수련자의 고민에 마음을 보태 주세요."}
            />
          )
        }
        ListFooterComponent={
          loadingMore ? <ActivityIndicator color={COLORS.textSecondary} /> : null
        }
        ItemSeparatorComponent={() => <View style={{ height: SPACING.sm }} />}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            activeOpacity={0.8}
            onPress={() => navigation.navigate("WorryPost", { postId: item.id })}
          >
            <Text style={styles.body} numberOfLines={4}>
              {item.body}
            </Text>
            {item.photos && item.photos.length > 0 ? (
              <View style={styles.thumbs}>
                {item.photos.map((u) => (
                  <Image key={u} source={{ uri: u }} style={styles.thumb} />
                ))}
              </View>
            ) : null}
            <View style={styles.meta}>
              <Text style={styles.metaText}>
                {item.is_mine ? "내 고민" : "익명의 수련자"}  {timeAgo(item.created_at)}
              </Text>
              <View style={{ flex: 1 }} />
              {item.has_teacher ? (
                <View style={styles.badge}>
                  <Ionicons name="school" size={11} color={COLORS.accent} />
                  <Text style={styles.badgeText}>요가 선생님 댓글</Text>
                </View>
              ) : null}
              <Ionicons name="chatbubble-outline" size={13} color={COLORS.textSecondary} />
              <Text style={styles.metaText}>{item.comment_count}</Text>
            </View>
          </TouchableOpacity>
        )}
      />
      <FabButton
        label="고민 나누기"
        onPress={() => navigation.navigate("WorryWrite")}
        style={{ position: "absolute", right: SPACING.lg, bottom: SPACING.lg + bottomInset }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: SPACING.lg, flexGrow: 1 },
  header: { flexDirection: "row", gap: 8, marginBottom: SPACING.md },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  body: { ...TEXT.body, color: COLORS.text },
  thumbs: { flexDirection: "row", gap: 6 },
  thumb: { width: 56, height: 56, borderRadius: RADIUS.sm, backgroundColor: COLORS.surfaceDark },
  meta: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { ...TEXT.caption, color: COLORS.textSecondary },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 2,
    paddingHorizontal: 8,
    marginRight: SPACING.sm,
  },
  badgeText: { fontFamily: FONT.sans, fontSize: 11, color: COLORS.accent },
});
