import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar } from "../../components/ui/Avatar";
import { Button } from "../../components/ui/Button";
import { DetailHeader } from "../../components/ui/DetailHeader";
import { SearchBar } from "../../components/ui/SearchBar";
import { SectionLabel } from "../../components/ui/SectionLabel";
import { COLORS } from "../../constants/Colors";
import { SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { usePivotStudios } from "../../hooks/usePivotStudios";
import { invitesApi, type InviteCandidate } from "../../lib/api/invites";
import { haptics } from "../../lib/haptics";
import { getCurrentCoords } from "../../lib/location";
import { RootStackParamList } from "../../navigation/types";

type Nav = NativeStackNavigationProp<RootStackParamList>;

function distLabel(m: number): string {
  if (m < 10) return "바로 옆";
  if (m < 1000) return `${Math.round(m)}m`;
  return `${(m / 1000).toFixed(1)}km`;
}

// 내 요가원 > 가입자 초대. 닉네임으로 검색하거나, 근처에서 "보이기"를 켠 사람을 찾아 초대한다.
// 초대받은 사람이 알림에서 수락하면 수련생 명단에 들어온다.
export default function TeacherInviteUsersScreen() {
  const navigation = useNavigation<Nav>();
  const { activeStudio } = usePivotStudios();
  const studioId = activeStudio?.id ?? null;

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<InviteCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const searchSeq = useRef(0);

  const [nearby, setNearby] = useState<InviteCandidate[] | null>(null);
  const [nearbyState, setNearbyState] = useState<"idle" | "loading" | "denied" | "error">("idle");

  // 이번 화면에서 초대를 보낸 사람 (서버 값보다 먼저 버튼을 바꾼다)
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);

  const q = query.trim();

  // 입력이 멈춘 뒤 검색. 늦게 도착한 이전 검색 결과가 덮어쓰지 않게 순번을 확인한다.
  useEffect(() => {
    if (!studioId || q.length < 2) {
      searchSeq.current += 1;
      setResults([]);
      setSearching(false);
      setSearchError(false);
      return;
    }
    const seq = ++searchSeq.current;
    setSearching(true);
    const timer = setTimeout(() => {
      invitesApi
        .search(studioId, q)
        .then((list) => {
          if (seq !== searchSeq.current) return;
          setResults(list);
          setSearchError(false);
        })
        .catch(() => {
          if (seq === searchSeq.current) setSearchError(true);
        })
        .finally(() => {
          if (seq === searchSeq.current) setSearching(false);
        });
    }, 300);
    return () => clearTimeout(timer);
  }, [q, studioId]);

  const scanNearby = useCallback(async () => {
    if (!studioId) return;
    setNearbyState("loading");
    const coords = await getCurrentCoords();
    if (!coords) {
      setNearbyState("denied");
      return;
    }
    try {
      setNearby(await invitesApi.findNearby(studioId, coords.lat, coords.lng));
      setNearbyState("idle");
    } catch {
      setNearbyState("error");
    }
  }, [studioId]);

  const invite = async (c: InviteCandidate) => {
    if (!studioId || busyId) return;
    setBusyId(c.user_id);
    haptics.medium();
    try {
      const status = await invitesApi.invite(studioId, c.user_id);
      if (status === "declined_recently") {
        Alert.alert("초대를 보내지 못했어요", "최근에 초대를 거절한 분이에요. 하루 뒤에 다시 보낼 수 있어요.");
      } else {
        setSent((prev) => new Set(prev).add(c.user_id));
      }
    } catch (e: any) {
      Alert.alert("초대를 보내지 못했어요", e?.message ?? "잠시 후 다시 시도해 주세요.");
    } finally {
      setBusyId(null);
    }
  };

  const renderRow = (c: InviteCandidate) => {
    const name = c.nickname ?? "이름 없음";
    const invited = c.invited || sent.has(c.user_id);
    return (
      <View key={c.user_id} style={styles.row}>
        <Avatar name={name} colorKey={c.user_id} avatarUrl={c.avatar_url} size={44} />
        <View style={styles.rowMain}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          {c.distance_m != null ? <Text style={styles.sub}>{distLabel(c.distance_m)}</Text> : null}
        </View>
        {c.is_member ? (
          <Text style={styles.stateText}>수련생</Text>
        ) : invited ? (
          <Text style={styles.stateText}>초대함</Text>
        ) : (
          <Button
            title="초대"
            size="small"
            onPress={() => invite(c)}
            loading={busyId === c.user_id}
            disabled={!!busyId}
          />
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <DetailHeader onBack={() => navigation.goBack()} title="가입자 초대" serif={false} />

      <View style={styles.searchWrap}>
        <SearchBar value={query} onChangeText={setQuery} placeholder="닉네임으로 검색" />
        <Text style={styles.hint}>
          초대를 보내면 상대방 알림에 표시되고, 수락하면 수련생 명단에 들어와요.
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {q.length >= 2 ? (
          <View style={styles.section}>
            <SectionLabel>검색 결과</SectionLabel>
            {searching && results.length === 0 ? (
              <ActivityIndicator color={COLORS.primary} style={styles.spinner} />
            ) : searchError ? (
              <Text style={styles.empty}>검색하지 못했어요. 잠시 후 다시 시도해 주세요.</Text>
            ) : results.length === 0 ? (
              <Text style={styles.empty}>"{q}" 닉네임을 쓰는 가입자가 없어요.</Text>
            ) : (
              results.map(renderRow)
            )}
          </View>
        ) : q.length === 1 ? (
          <Text style={styles.empty}>두 글자 이상 입력해 주세요.</Text>
        ) : null}

        <View style={styles.section}>
          <SectionLabel>근처에서 찾기</SectionLabel>
          {nearbyState === "loading" ? (
            <ActivityIndicator color={COLORS.primary} style={styles.spinner} />
          ) : nearby === null ? (
            <>
              <Text style={styles.empty}>
                {nearbyState === "denied"
                  ? "위치 권한이 필요해요. 기기 설정에서 위치 권한을 허용해 주세요."
                  : nearbyState === "error"
                    ? "근처 가입자를 찾지 못했어요. 다시 시도해 주세요."
                    : "설정에서 \"근처 선생님에게 보이기\"를 켠 가입자 중 300m 안에 있는 사람을 찾아요."}
              </Text>
              <Button
                title="근처 가입자 찾기"
                variant="secondary"
                onPress={scanNearby}
                prefix={<Ionicons name="location-outline" size={16} color={COLORS.text} />}
                style={styles.scanBtn}
              />
            </>
          ) : nearby.length === 0 ? (
            <>
              <Text style={styles.empty}>근처에 보이기를 켠 가입자가 없어요.</Text>
              <Button title="다시 찾기" variant="secondary" onPress={scanNearby} style={styles.scanBtn} />
            </>
          ) : (
            <>
              {nearby.map(renderRow)}
              <Button title="다시 찾기" variant="secondary" onPress={scanNearby} style={styles.scanBtn} />
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  searchWrap: { paddingHorizontal: SPACING.gutter, paddingBottom: SPACING.sm },
  hint: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontFamily: FONT.sansRegular,
    lineHeight: 17,
    marginTop: SPACING.sm,
  },
  list: { paddingHorizontal: SPACING.gutter, paddingBottom: SPACING.xxl },
  section: { marginTop: SPACING.lg },
  spinner: { marginVertical: SPACING.xl },
  empty: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontFamily: FONT.sansRegular,
    lineHeight: 19,
    paddingVertical: SPACING.md,
  },
  scanBtn: { alignSelf: "flex-start", marginTop: SPACING.sm },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  rowMain: { flex: 1, gap: 2 },
  name: { color: COLORS.text, fontSize: 15, fontFamily: FONT.sansBold },
  sub: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONT.sans },
  stateText: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONT.sans, paddingHorizontal: SPACING.sm },
});
