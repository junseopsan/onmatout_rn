import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { FONT, TEXT } from "../../constants/Typography";
import { worryApi, type WorryPost } from "../../lib/api/worry";
import { timeAgo } from "../../lib/utils/date";
import { RootStackParamList } from "../../navigation/types";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { SegmentedControl } from "../ui/SegmentedControl";

type Nav = NativeStackNavigationProp<RootStackParamList>;

// 함께 나누기: 익명 고민 목록. 모두의 고민 / 내 고민.
// topInset, bottomInset: 고민 상담소 탭의 머리줄과 탭 바에 가리지 않게 띄우는 값
export function WorryBoard({ topInset = 0, bottomInset = 0 }: { topInset?: number; bottomInset?: number } = {}) {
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
      <FlatList
        data={posts}
        keyExtractor={(p) => p.id}
        contentContainerStyle={[
          styles.list,
          { paddingTop: SPACING.lg + topInset, paddingBottom: 120 + bottomInset },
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
            <Text style={styles.intro}>
              이름 없이 고민을 나누고, 다른 수련자의 고민에 마음을 보태 주세요.
            </Text>
            <SegmentedControl
              options={[
                { value: "all" as const, label: "모두의 고민" },
                { value: "mine" as const, label: "내 고민" },
              ]}
              value={scope}
              onChange={(v) => {
                setScope(v);
                setLoading(true);
              }}
            />
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator style={{ marginTop: SPACING.xl }} color={COLORS.textSecondary} />
          ) : (
            <EmptyState
              icon="🌱"
              title={scope === "mine" ? "아직 올린 고민이 없어요" : "아직 올라온 고민이 없어요"}
              description={"요가하면서 생긴 고민을\n첫 번째로 나눠 보세요."}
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
              {item.has_teacher ? <Text style={styles.badge}>선생님 답변</Text> : null}
              <Ionicons name="chatbubble-outline" size={13} color={COLORS.textSecondary} />
              <Text style={styles.metaText}>{item.comment_count}</Text>
            </View>
          </TouchableOpacity>
        )}
      />
      <View style={[styles.writeWrap, { bottom: SPACING.xl + bottomInset }]}>
        <Button
          title="고민 나누기"
          onPress={() => navigation.navigate("WorryWrite")}
          prefix={<Ionicons name="create-outline" size={16} color={COLORS.white} />}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: SPACING.lg, paddingBottom: 120, flexGrow: 1 },
  header: { gap: SPACING.md, marginBottom: SPACING.md },
  intro: { ...TEXT.caption, color: COLORS.textSecondary },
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
    fontFamily: FONT.sansBold,
    fontSize: 11,
    color: COLORS.accent,
    marginRight: SPACING.sm,
  },
  writeWrap: {
    position: "absolute",
    left: SPACING.lg,
    right: SPACING.lg,
    bottom: SPACING.xl,
  },
});
