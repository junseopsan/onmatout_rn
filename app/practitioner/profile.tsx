import { RouteProp, useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Image } from "expo-image";
import React, { useCallback, useState } from "react";
import { Dimensions, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { PersonMenu } from "../../components/dm/PersonMenu";
import { Avatar } from "../../components/ui/Avatar";
import { Button } from "../../components/ui/Button";
import { DetailHeader } from "../../components/ui/DetailHeader";
import { EmptyState } from "../../components/ui/EmptyState";
import { LoadingDots } from "../../components/ui/LoadingDots";
import { COLORS } from "../../constants/Colors";
import { SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { useNotification } from "../../contexts/NotificationContext";
import { useAuth } from "../../hooks/useAuth";
import { dmApi, type PractitionerProfile } from "../../lib/api/dm";
import { getAsanaThumbnailSource } from "../../lib/asanaImages";
import { RootStackParamList } from "../../navigation/types";

type Nav = NativeStackNavigationProp<RootStackParamList>;
type R = RouteProp<RootStackParamList, "PractitionerProfile">;

const COLS = 3;
const GAP = 10;

// "2026-12-10" 을 "12.10" 으로
const monthDay = (d: string) => {
  const [, m, day] = d.split("-").map(Number);
  return m && day ? `${m}.${day}` : "";
};

// 다른 수련자의 프로필: 닉네임, 사진, 소개, 모은 카드. 카드에 쓴 글과 수련 기록은 보이지 않는다.
export default function PractitionerProfileScreen() {
  const navigation = useNavigation<Nav>();
  const { userId } = useRoute<R>().params;
  const { user } = useAuth();
  const { showSnackbar } = useNotification();
  const [profile, setProfile] = useState<PractitionerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [opening, setOpening] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const isMe = user?.id === userId;

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      dmApi
        .profile(userId)
        .then((p) => alive && setProfile(p))
        .catch(() => alive && setProfile(null))
        .finally(() => alive && setLoading(false));
      return () => {
        alive = false;
      };
    }, [userId]),
  );

  const name = profile?.name?.trim() || "수련자";

  const openChat = async () => {
    if (opening) return;
    setOpening(true);
    try {
      const threadId = profile?.thread?.id ?? (await dmApi.open(userId));
      navigation.navigate("DmThread", { threadId, peerId: userId, peerName: name });
    } catch {
      showSnackbar("대화를 열지 못했어요.", "error");
    } finally {
      setOpening(false);
    }
  };

  const w = Math.floor((Dimensions.get("window").width - SPACING.gutter * 2 - GAP * (COLS - 1)) / COLS);
  const thread = profile?.thread;
  const chatLabel = !thread
    ? "대화 요청하기"
    : thread.status === "accepted"
      ? "대화하기"
      : thread.requested_by === user?.id
        ? "보낸 요청 보기"
        : "받은 요청 보기";

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <DetailHeader
        onBack={() => navigation.goBack()}
        title={loading ? "" : name}
        serif={false}
        trailing={
          profile && !isMe
            ? { kind: "icon", icon: "ellipsis-horizontal", onPress: () => setMenuOpen(true) }
            : undefined
        }
      />
      {loading ? (
        <LoadingDots style={{ marginTop: 80 }} />
      ) : !profile ? (
        <EmptyState title="볼 수 없는 프로필이에요" description="둘러보기를 끈 수련자일 수 있어요." />
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.head}>
            <Avatar name={name} colorKey={userId} avatarUrl={profile.avatar_url} size={72} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{name}</Text>
              <Text style={styles.meta}>모은 카드 {profile.cards.length}장</Text>
            </View>
          </View>
          {profile.bio?.trim() ? <Text style={styles.bio}>{profile.bio.trim()}</Text> : null}
          {!isMe ? (
            <Button title={chatLabel} onPress={openChat} loading={opening} fullWidth style={{ marginTop: SPACING.lg }} />
          ) : null}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>모은 카드</Text>
            {profile.cards.length === 0 ? (
              <Text style={styles.none}>아직 모은 카드가 없어요.</Text>
            ) : (
              <View style={styles.grid}>
                {profile.cards.map((c) => {
                  const thumb = getAsanaThumbnailSource(c.asana.image_number ?? null);
                  return (
                    <TouchableOpacity
                      key={c.id}
                      style={[styles.card, { width: w, height: Math.round(w * 1.3) }]}
                      activeOpacity={0.85}
                      onPress={() => navigation.navigate("AsanaDetail", { id: c.asana.id })}
                    >
                      <Text style={styles.cardDate}>{monthDay(c.date)}</Text>
                      <View style={styles.imgWrap}>
                        {thumb ? <Image source={thumb} style={styles.img} contentFit="contain" /> : null}
                      </View>
                      <Text style={styles.cardName} numberOfLines={1}>
                        {c.asana.sanskrit_name_kr}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        </ScrollView>
      )}

      <PersonMenu
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        userId={userId}
        onBlocked={() => navigation.goBack()}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  content: { paddingHorizontal: SPACING.gutter, paddingTop: SPACING.md, paddingBottom: 48 },
  head: { flexDirection: "row", alignItems: "center", gap: 16 },
  name: { color: COLORS.text, fontSize: 20, fontFamily: FONT.sansSemiBold },
  meta: { color: COLORS.textSecondary, fontSize: 13, fontFamily: FONT.sansRegular, marginTop: 4 },
  bio: { color: COLORS.text, fontSize: 14, lineHeight: 22, fontFamily: FONT.sansRegular, marginTop: SPACING.lg },
  section: {
    marginTop: SPACING.xl,
    paddingTop: SPACING.xl,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  sectionTitle: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontFamily: FONT.sansSemiBold,
    marginBottom: SPACING.md,
  },
  none: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONT.sansRegular },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: GAP },
  card: { borderRadius: 12, backgroundColor: "#F5F0E8", padding: 8, overflow: "hidden" },
  cardDate: {
    position: "absolute",
    top: 6,
    right: 8,
    color: "#8A7F74",
    fontSize: 10,
    fontFamily: FONT.sansBold,
    zIndex: 1,
  },
  imgWrap: { flex: 1, alignItems: "center", justifyContent: "center", marginTop: 6 },
  img: { width: "100%", height: "100%" },
  cardName: { color: "#2D2421", fontSize: 11, fontFamily: FONT.sansBold, textAlign: "center", paddingTop: 4 },
});
