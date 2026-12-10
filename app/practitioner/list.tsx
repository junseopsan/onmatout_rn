import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar } from "../../components/ui/Avatar";
import { Button } from "../../components/ui/Button";
import { DetailHeader } from "../../components/ui/DetailHeader";
import { EmptyState } from "../../components/ui/EmptyState";
import { LoadingDots } from "../../components/ui/LoadingDots";
import { SearchBar } from "../../components/ui/SearchBar";
import { Sheet } from "../../components/ui/Sheet";
import { COLORS } from "../../constants/Colors";
import { SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { useNotification } from "../../contexts/NotificationContext";
import { useAuth } from "../../hooks/useAuth";
import { dmApi, type Practitioner } from "../../lib/api/dm";
import { RootStackParamList } from "../../navigation/types";

type Nav = NativeStackNavigationProp<RootStackParamList>;

// 수련자 둘러보기: 둘러보기를 켠 사람끼리만 서로 보인다.
// 아직 켜지 않았으면 먼저 참여할지 묻는다.
export default function PractitionerListScreen() {
  const navigation = useNavigation<Nav>();
  const { user } = useAuth();
  const { showSnackbar } = useNotification();

  const [joined, setJoined] = useState<boolean | null>(null);
  const [joining, setJoining] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [people, setPeople] = useState<Practitioner[]>([]);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    if (!user?.id) return;
    dmApi.getBrowseVisible(user.id).then(setJoined).catch(() => setJoined(false));
  }, [user?.id]);

  const load = useCallback(async (q: string) => {
    const my = ++seq.current;
    try {
      const list = await dmApi.browse(q);
      if (my !== seq.current) return;
      setPeople(list);
      setMore(list.length >= 30);
    } catch {
      if (my === seq.current) setPeople([]);
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, []);

  // 차단하고 돌아오면 목록에서 빠져 있어야 한다
  useFocusEffect(
    useCallback(() => {
      if (!joined) return;
      const t = setTimeout(() => load(search), search ? 250 : 0);
      return () => clearTimeout(t);
    }, [joined, search, load]),
  );

  const loadMore = async () => {
    if (!more || loadingMore || people.length === 0) return;
    setLoadingMore(true);
    try {
      const list = await dmApi.browse(search, people.length);
      setPeople((prev) => [...prev, ...list.filter((p) => !prev.some((x) => x.user_id === p.user_id))]);
      setMore(list.length >= 30);
    } catch {
      setMore(false);
    } finally {
      setLoadingMore(false);
    }
  };

  const join = async () => {
    setJoining(true);
    try {
      await dmApi.setBrowseVisible(true);
      setLoading(true);
      setJoined(true);
    } catch {
      showSnackbar("참여하지 못했어요. 잠시 후 다시 시도해 주세요.", "error");
    } finally {
      setJoining(false);
    }
  };

  const leave = async () => {
    setMenuOpen(false);
    try {
      await dmApi.setBrowseVisible(false);
      setJoined(false);
      setPeople([]);
      showSnackbar("둘러보기에서 내 프로필을 숨겼어요.", "success");
    } catch {
      showSnackbar("바꾸지 못했어요.", "error");
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <DetailHeader
        onBack={() => navigation.goBack()}
        title="수련자 둘러보기"
        serif={false}
        trailing={
          joined
            ? { kind: "icon", icon: "ellipsis-horizontal", onPress: () => setMenuOpen(true) }
            : undefined
        }
      />

      {joined === null ? (
        <LoadingDots style={{ marginTop: 80 }} />
      ) : !joined ? (
        <View style={styles.join}>
          <Text style={styles.joinTitle}>다른 수련자를 만나 보세요</Text>
          <Text style={styles.joinDesc}>
            참여하면 내 프로필도 다른 수련자에게 보여요.{"\n"}
            보이는 것은 닉네임, 사진, 소개, 모은 카드예요.{"\n"}
            수련 기록과 카드에 쓴 글은 나만 봐요.
          </Text>
          <Button title="참여하기" onPress={join} loading={joining} fullWidth style={{ marginTop: SPACING.xl }} />
          <Text style={styles.joinNote}>언제든 이 화면의 메뉴에서 다시 숨길 수 있어요.</Text>
        </View>
      ) : (
        <FlatList
          data={people}
          keyExtractor={(p) => p.user_id}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          ListHeaderComponent={
            <SearchBar
              value={search}
              onChangeText={setSearch}
              placeholder="닉네임으로 찾기"
              style={{ marginBottom: SPACING.sm }}
            />
          }
          ListEmptyComponent={
            loading ? (
              <LoadingDots style={{ marginTop: 60 }} />
            ) : (
              <EmptyState
                title={search ? "찾는 수련자가 없어요" : "아직 참여한 수련자가 없어요"}
                description={search ? undefined : "조금 뒤에 다시 들러 보세요."}
              />
            )
          }
          ListFooterComponent={loadingMore ? <ActivityIndicator color={COLORS.textSecondary} /> : null}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.row}
              activeOpacity={0.8}
              onPress={() => navigation.navigate("PractitionerProfile", { userId: item.user_id })}
            >
              <Avatar name={item.name} colorKey={item.user_id} avatarUrl={item.avatar_url} size={48} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.sub} numberOfLines={1}>
                  {item.bio?.trim() ? item.bio.trim() : `모은 카드 ${item.card_count}장`}
                </Text>
              </View>
              {item.bio?.trim() && item.card_count > 0 ? (
                <Text style={styles.count}>카드 {item.card_count}장</Text>
              ) : null}
            </TouchableOpacity>
          )}
        />
      )}

      <Sheet visible={menuOpen} onClose={() => setMenuOpen(false)}>
        <Button title="둘러보기에서 내 프로필 숨기기" variant="secondary" onPress={leave} />
      </Sheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  join: { paddingHorizontal: SPACING.gutter, paddingTop: 64 },
  joinTitle: { color: COLORS.text, fontSize: 20, fontFamily: FONT.sansSemiBold, textAlign: "center" },
  joinDesc: {
    color: COLORS.textSecondary,
    fontSize: 14,
    lineHeight: 23,
    fontFamily: FONT.sansRegular,
    textAlign: "center",
    marginTop: SPACING.md,
  },
  joinNote: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontFamily: FONT.sansRegular,
    textAlign: "center",
    marginTop: SPACING.md,
  },
  list: { paddingHorizontal: SPACING.gutter, paddingTop: SPACING.sm, paddingBottom: 48, flexGrow: 1 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  name: { color: COLORS.text, fontSize: 15, fontFamily: FONT.sansSemiBold },
  sub: { color: COLORS.textSecondary, fontSize: 13, fontFamily: FONT.sansRegular, marginTop: 3 },
  count: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONT.sansRegular },
});
