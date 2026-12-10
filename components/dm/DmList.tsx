import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useState } from "react";
import { RefreshControl, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Reanimated from "react-native-reanimated";
import { COLORS } from "../../constants/Colors";
import { SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { useAuth } from "../../hooks/useAuth";
import { dmApi, type DmThreadSummary } from "../../lib/api/dm";
import { yogaAIApi } from "../../lib/api/yogaAI";
import { timeAgo } from "../../lib/utils/date";
import { RootStackParamList } from "../../navigation/types";
import { Avatar } from "../ui/Avatar";
import { OmIcon } from "../ui/OmIcon";

type Nav = NativeStackNavigationProp<RootStackParamList>;

// 요가톡 탭의 대화 칸: 맨 위에 AI 상담이 고정되어 있고, 그 아래 수련자와의 1:1 대화.
export function DmList({
  topInset = 0,
  bottomInset = 0,
  onScroll,
  onUnread,
}: {
  topInset?: number;
  bottomInset?: number;
  onScroll?: React.ComponentProps<typeof Reanimated.FlatList>["onScroll"];
  // 안 읽은 대화 수가 바뀌면 알려 준다 (탭 위 칸의 빨간 점)
  onUnread?: (n: number) => void;
}) {
  const navigation = useNavigation<Nav>();
  const { user } = useAuth();
  const [threads, setThreads] = useState<DmThreadSummary[]>([]);
  const [aiLast, setAiLast] = useState<{ question: string; created_at: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const list = await dmApi.list();
      setThreads(list);
      onUnread?.(list.filter((t) => t.unread).length);
    } catch {
      // 못 읽으면 그대로 둔다 (아래로 당겨 다시 읽기)
    }
    if (user?.id) yogaAIApi.lastQuestion(user.id).then(setAiLast).catch(() => {});
  }, [user?.id, onUnread]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const preview = (t: DmThreadSummary) => {
    if (!t.last_body) return "첫 인사를 보내 보세요";
    return t.last_sender_id === user?.id ? `나: ${t.last_body}` : t.last_body;
  };

  return (
    <Reanimated.FlatList
      onScroll={onScroll}
      scrollEventThrottle={16}
      data={threads}
      keyExtractor={(t) => t.id}
      contentContainerStyle={[
        styles.list,
        { paddingTop: SPACING.sm + topInset, paddingBottom: SPACING.xl + bottomInset },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
          tintColor={COLORS.textSecondary}
        />
      }
      ListHeaderComponent={
        <TouchableOpacity
          style={styles.row}
          activeOpacity={0.8}
          onPress={() => navigation.navigate("YogaAiAssistant")}
        >
          <View style={styles.aiAvatar}>
            <OmIcon size={26} color={COLORS.white} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>AI 상담</Text>
            <Text style={styles.preview} numberOfLines={1}>
              {aiLast ? `나: ${aiLast.question}` : "요가 고민을 편하게 털어놓으세요"}
            </Text>
          </View>
          {aiLast ? <Text style={styles.time}>{timeAgo(aiLast.created_at)}</Text> : null}
        </TouchableOpacity>
      }
      ListFooterComponent={
        <TouchableOpacity
          style={styles.browse}
          activeOpacity={0.8}
          onPress={() => navigation.navigate("PractitionerList")}
        >
          <View style={styles.browseIcon}>
            <Ionicons name="people-outline" size={22} color={COLORS.text} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>수련자 둘러보기</Text>
            <Text style={styles.preview} numberOfLines={1}>
              다른 수련자의 카드를 구경하고 대화를 청해 보세요
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
        </TouchableOpacity>
      }
      renderItem={({ item }) => {
        const name = item.peer_name?.trim() || "수련자";
        const incoming = item.status === "pending" && item.requested_by !== user?.id;
        return (
          <TouchableOpacity
            style={styles.row}
            activeOpacity={0.8}
            onPress={() =>
              navigation.navigate("DmThread", { threadId: item.id, peerId: item.peer_id, peerName: name })
            }
          >
            <Avatar name={name} colorKey={item.peer_id} avatarUrl={item.peer_avatar_url} size={48} />
            <View style={{ flex: 1 }}>
              <View style={styles.nameRow}>
                <Text style={[styles.name, { flexShrink: 1 }]} numberOfLines={1}>
                  {name}
                </Text>
                {item.status === "pending" ? (
                  <View style={styles.chip}>
                    <Text style={styles.chipText}>{incoming ? "대화 요청" : "요청 보냄"}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.preview} numberOfLines={1}>
                {preview(item)}
              </Text>
            </View>
            <View style={styles.right}>
              <Text style={styles.time}>{timeAgo(item.last_at)}</Text>
              {item.unread ? <View style={styles.dot} /> : null}
            </View>
          </TouchableOpacity>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: SPACING.lg, flexGrow: 1 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  aiAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  name: { color: COLORS.text, fontSize: 15, fontFamily: FONT.sansSemiBold },
  preview: { color: COLORS.textSecondary, fontSize: 13, fontFamily: FONT.sansRegular, marginTop: 3 },
  time: { color: COLORS.textMuted, fontSize: 11, fontFamily: FONT.sansRegular },
  right: { alignItems: "flex-end", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.primary },
  chip: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  chipText: { color: COLORS.accent, fontSize: 10, fontFamily: FONT.sansSemiBold },
  browse: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  browseIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },
});
