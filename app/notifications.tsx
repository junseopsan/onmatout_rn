import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { DetailHeader } from "../components/ui/DetailHeader";
import { invitesApi } from "../lib/api/invites";
import { useStudentStudioStore } from "../stores/studentStudioStore";
import { useAuth } from "../hooks/useAuth";
import { EmptyState } from "../components/ui/EmptyState";
import { IconBadge } from "../components/ui/IconBadge";
import { COLORS } from "../constants/Colors";
import { SPACING } from "../constants/Design";
import {
  notificationsApi,
  type AppNotification,
} from "../lib/api/notifications";
import { RootStackParamList } from "../navigation/types";
import { timeAgo } from "../lib/utils/date";
import { FONT } from "../constants/Typography";
import { LoadingDots } from "../components/ui/LoadingDots";

type Nav = NativeStackNavigationProp<RootStackParamList>;
type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

const TYPE_META: Record<
  AppNotification["type"],
  { icon: IoniconName; color: string }
> = {
  yoga_talk: { icon: "chatbubble-ellipses-outline", color: COLORS.accent },
  student_invite: { icon: "person-add-outline", color: COLORS.accent },
  general: { icon: "notifications-outline", color: COLORS.textSecondary },
};

export default function NotificationsScreen() {
  const navigation = useNavigation<Nav>();
  const { user } = useAuth();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const list = await notificationsApi.list();
      setItems(list);
    } catch (e) {
      console.warn("[Notifications] load failed", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const hasUnread = items.some((n) => !n.read_at);

  const markAll = async () => {
    setItems((prev) =>
      prev.map((n) =>
        n.read_at ? n : { ...n, read_at: new Date().toISOString() },
      ),
    );
    try {
      await notificationsApi.markAllRead();
    } catch {
      load();
    }
  };

  const openItem = async (n: AppNotification) => {
    if (!n.read_at) {
      setItems((prev) =>
        prev.map((x) =>
          x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x,
        ),
      );
      notificationsApi.markRead(n.id).catch(() => undefined);
    }
    // 딥링크 / 액션
    if (n.data?.dm_thread_id) {
      navigation.navigate("DmThread", { threadId: n.data.dm_thread_id });
    } else if (n.type === "yoga_talk" && n.data?.thread_id) {
      navigation.navigate("YogaTalkThread", { threadId: n.data.thread_id });
    } else if (n.data?.room_id) {
      // 요가원 전체방, 그룹방의 새 메시지
      navigation.navigate("ChatRoom", { roomId: n.data.room_id });
    } else if (n.type === "student_invite" && n.data?.invite_id) {
      Alert.alert(
        "요가원 초대",
        `${n.body ?? "요가원에서 초대했어요."}\n\n수락하면 이 요가원의 수련생으로 연결되고 선생님과 요가톡을 할 수 있어요.`,
        [
          { text: "나중에", style: "cancel" },
          {
            text: "거절",
            style: "destructive",
            onPress: () => invitesApi.decline(n.data!.invite_id).catch(() => undefined),
          },
          {
            text: "수락",
            onPress: async () => {
              try {
                await invitesApi.accept(n.data!.invite_id);
                if (user?.id) useStudentStudioStore.getState().loadMemberships(user.id);
                Alert.alert("연결 완료", "요가원과 연결됐어요.");
              } catch (e: any) {
                const msg = String(e?.message ?? "");
                Alert.alert(
                  "수락하지 못했어요",
                  msg.includes("INVITE_CLOSED") ? "이미 처리한 초대예요." : "잠시 후 다시 시도해 주세요.",
                );
              }
            },
          },
        ],
      );
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <DetailHeader
        onBack={() => navigation.goBack()}
        title="알림"
        serif={false}
        trailing={
          hasUnread
            ? { kind: "text", label: "모두 읽음", tone: "primary", onPress: markAll }
            : undefined
        }
      />

      {loading ? (
        <LoadingDots style={{ marginTop: 60 }} />
      ) : items.length === 0 ? (
        <EmptyState
          icon="🔔"
          title="알림이 없어요"
          description="새 요가톡 메시지나 요가원 알림이 오면 여기에 모입니다."
        />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(n) => n.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={styles.divider} />}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={COLORS.accent}
            />
          }
          renderItem={({ item: n }) => {
            const meta = TYPE_META[n.type] ?? TYPE_META.general;
            return (
              <TouchableOpacity
                style={[styles.row, !n.read_at && styles.rowUnread]}
                onPress={() => openItem(n)}
                activeOpacity={0.7}
              >
                <IconBadge name={meta.icon} size={36} color={meta.color} />
                <View style={styles.rowMain}>
                  <Text
                    style={[styles.rowTitle, !n.read_at && styles.rowTitleUnread]}
                    numberOfLines={1}
                  >
                    {n.title}
                  </Text>
                  {n.body ? (
                    <Text style={styles.rowBody} numberOfLines={2}>
                      {n.body}
                    </Text>
                  ) : null}
                  <Text style={styles.rowTime}>{timeAgo(n.created_at)}</Text>
                </View>
                {!n.read_at ? <View style={styles.unreadDot} /> : null}
              </TouchableOpacity>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  list: { paddingHorizontal: SPACING.gutter, paddingVertical: SPACING.sm },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: COLORS.border },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
  },
  rowUnread: {},
  rowMain: { flex: 1, gap: 2 },
  rowTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontFamily: FONT.sansSemiBold,
  },
  rowTitleUnread: { fontFamily: FONT.sansBold},
  rowBody: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontFamily: FONT.sansRegular,
    lineHeight: 17,
  },
  rowTime: { color: COLORS.textMuted, fontSize: 11, fontFamily: FONT.sansRegular, marginTop: 2 },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
  },
});
