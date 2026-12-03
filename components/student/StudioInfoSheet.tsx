import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import {
  Dimensions,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { studentBookingApi, type StudioFullInfo } from "../../lib/api/studentBooking";
import { haptics } from "../../lib/haptics";
import { Sheet } from "../ui/Sheet";
import { LoadingDots } from "../ui/LoadingDots";

interface Props {
  studioId: string | null;
  studioName?: string;
  visible: boolean;
  onClose: () => void;
}

function instaHandle(v: string): string {
  const s = v.trim();
  if (s.startsWith("@")) return s;
  const stripped = s.replace(/^https?:\/\//, "").replace(/^www\./, "");
  const m = stripped.match(/instagram\.com\/([^/?#]+)/i);
  const handle = m ? m[1] : (stripped.replace(/\/+$/, "").split("/").pop() ?? s);
  return `@${handle.replace(/^@/, "")}`;
}

function displayUrl(v: string): string {
  return v
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "");
}

function callPhone(num: string) {
  haptics.select();
  Linking.openURL(`tel:${num.replace(/[^\d+]/g, "")}`).catch(() => undefined);
}
function openUrl(url: string) {
  haptics.select();
  const u = url.startsWith("http") ? url : `https://${url}`;
  Linking.openURL(u).catch(() => undefined);
}

const DAY_ORDER: { key: string; label: string }[] = [
  { key: "1", label: "월" },
  { key: "2", label: "화" },
  { key: "3", label: "수" },
  { key: "4", label: "목" },
  { key: "5", label: "금" },
  { key: "6", label: "토" },
  { key: "0", label: "일" },
];

// 수련생이 보는 요가원 소개 시트. 수련 탭에서 요가원 이름 옆 "소개"를 누르면 열린다.
export function StudioInfoSheet({ studioId, studioName, visible, onClose }: Props) {
  const [studio, setStudio] = useState<StudioFullInfo | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!visible || !studioId) return;
    let alive = true;
    setFailed(false);
    if (studio?.id !== studioId) setStudio(null);
    studentBookingApi
      .getStudioFullInfo(studioId)
      .then((info) => {
        if (!alive) return;
        if (info) setStudio(info);
        else setFailed(true);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, studioId]);

  return (
    <Sheet visible={visible} onClose={onClose} title={studio?.name ?? studioName ?? "요가원"} heightPct={0.75}>
      {studio ? (
        <StudioInfoBody studio={studio} />
      ) : failed ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.empty}>요가원 정보를 불러오지 못했어요.</Text>
          </View>
        ) : (
          <LoadingDots style={{ marginVertical: 32 }} />
      )}
    </Sheet>
  );
}

function StudioInfoBody({ studio }: { studio: StudioFullInfo }) {
  const hasContact =
    !!studio.phone ||
    !!studio.instagram_url ||
    !!studio.kakao_url ||
    !!studio.website_url;
  const hasPricing = !!studio.pricing_text || !!studio.pricing_image_url;
  const hasPolicy =
    !!studio.policy_text ||
    !!studio.policy_image_url ||
    !!studio.rules_image_url;
  const hasIntro = !!studio.description || !!studio.description_image_url;
  const hourRows = DAY_ORDER.filter((d) => studio.hours_by_day?.[d.key]);
  const hasOps = hourRows.length > 0;
  const hasPhotos = studio.photos.length > 0;
  const hasAny =
    !!studio.location || hasIntro || hasOps || hasPhotos || hasContact ||
    hasPricing || hasPolicy || !!studio.bank_account;

  return (
    <>
        {!hasAny ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.empty}>등록된 안내가 없어요.</Text>
          </View>
        ) : null}

        {hasPhotos ? (
          <PhotoSlider photos={studio.photos} />
        ) : null}

        {hasIntro ? (
          <View style={styles.guideSection}>
            <Text style={styles.guideTitle}>소개</Text>
            {studio.description ? (
              <Text style={styles.guideBody}>{studio.description}</Text>
            ) : null}
            {studio.description_image_url ? (
              <Image
                source={{ uri: studio.description_image_url }}
                style={styles.guideImage}
                resizeMode="contain"
              />
            ) : null}
          </View>
        ) : null}

        {studio.location ? (
          <View style={styles.guideSection}>
            <Text style={styles.guideTitle}>주소</Text>
            {studio.map_url ? (
              <Pressable
                style={styles.ruleLine}
                onPress={() => openUrl(studio.map_url!)}
              >
                <Ionicons
                  name="location-outline"
                  size={15}
                  color={COLORS.accent}
                />
                <Text
                  style={[
                    styles.guideBody,
                    { flex: 1, color: COLORS.accent },
                  ]}
                >
                  {studio.location}
                </Text>
                <Ionicons
                  name="open-outline"
                  size={14}
                  color={COLORS.accent}
                />
              </Pressable>
            ) : (
              <View style={styles.ruleLine}>
                <Ionicons
                  name="location-outline"
                  size={15}
                  color={COLORS.textSecondary}
                />
                <Text style={[styles.guideBody, { flex: 1 }]}>
                  {studio.location}
                </Text>
              </View>
            )}
          </View>
        ) : null}

        {hasOps ? (
          <View style={styles.guideSection}>
            <Text style={styles.guideTitle}>운영 안내</Text>
            <View style={styles.hourGrid}>
              {hourRows.map((d) => (
                <View key={d.key} style={styles.hourRow}>
                  <Text style={styles.hourDay}>{d.label}</Text>
                  <Text style={styles.hourVal} numberOfLines={1}>
                    {studio.hours_by_day?.[d.key]}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}


        {hasContact ? (
          <View style={styles.actionsRow}>
            {studio.phone ? (
              <Pressable
                onPress={() => callPhone(studio.phone!)}
                style={styles.actionBtn}
              >
                <Ionicons name="call" size={15} color={COLORS.text} />
                <Text style={styles.actionText} numberOfLines={1}>
                  {studio.phone}
                </Text>
              </Pressable>
            ) : null}
            {studio.kakao_url ? (
              <Pressable
                onPress={() => openUrl(studio.kakao_url!)}
                style={styles.actionBtn}
              >
                <Ionicons
                  name="chatbubble-ellipses"
                  size={15}
                  color="#FAE100"
                />
                <Text style={styles.actionText} numberOfLines={1}>
                  카카오톡
                </Text>
              </Pressable>
            ) : null}
            {studio.instagram_url ? (
              <Pressable
                onPress={() => openUrl(studio.instagram_url!)}
                style={styles.actionBtn}
              >
                <Ionicons name="logo-instagram" size={15} color="#E1306C" />
                <Text style={styles.actionText} numberOfLines={1}>
                  {instaHandle(studio.instagram_url)}
                </Text>
              </Pressable>
            ) : null}
            {studio.website_url ? (
              <Pressable
                onPress={() => openUrl(studio.website_url!)}
                style={styles.actionBtn}
              >
                <Ionicons name="globe-outline" size={15} color={COLORS.text} />
                <Text style={styles.actionText} numberOfLines={1}>
                  {displayUrl(studio.website_url)}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <>
            {studio.bank_account ? (
              <View style={styles.accountBox}>
                <View style={styles.accountHeader}>
                  <Ionicons
                    name="card-outline"
                    size={15}
                    color={COLORS.accent}
                  />
                  <Text style={styles.accountLabel}>계좌번호</Text>
                </View>
                <Text style={styles.accountValue} selectable>
                  {studio.bank_account}
                </Text>
              </View>
            ) : null}

            {hasPricing ? (
              <View style={styles.guideSection}>
                <Text style={styles.guideTitle}>가격 안내</Text>
                {studio.pricing_text ? (
                  <Text style={styles.guideBody}>{studio.pricing_text}</Text>
                ) : null}
                {studio.pricing_image_url ? (
                  <Image
                    source={{ uri: studio.pricing_image_url }}
                    style={styles.guideImage}
                    resizeMode="contain"
                  />
                ) : null}
              </View>
            ) : null}

            {hasPolicy ? (
              <View style={styles.guideSection}>
                <Text style={styles.guideTitle}>등록 안내</Text>
                {studio.policy_text ? (
                  <Text style={styles.guideBody}>{studio.policy_text}</Text>
                ) : null}
                {studio.policy_image_url ? (
                  <Image
                    source={{ uri: studio.policy_image_url }}
                    style={styles.guideImage}
                    resizeMode="contain"
                  />
                ) : null}
                {studio.rules_image_url ? (
                  <Image
                    source={{ uri: studio.rules_image_url }}
                    style={styles.guideImage}
                    resizeMode="contain"
                  />
                ) : null}
              </View>
            ) : null}
        </>
    </>
  );
}

function PhotoSlider({ photos }: { photos: string[] }) {
  const [idx, setIdx] = useState(0);
  // 시트 본문은 좌우 SPACING.xl 패딩이 있으므로 슬라이드 폭을 거기에 맞춘다.
  const width = Dimensions.get("window").width - SPACING.xl * 2;
  return (
    <View style={styles.sliderWrap}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) =>
          setIdx(Math.round(e.nativeEvent.contentOffset.x / width))
        }
      >
        {photos.map((url) => (
          <Image
            key={url}
            source={{ uri: url }}
            style={{ width, height: 200, borderRadius: 12 }}
          />
        ))}
      </ScrollView>
      {photos.length > 1 ? (
        <View style={styles.dotsRow}>
          {photos.map((_, i) => (
            <View key={i} style={[styles.dot, i === idx && styles.dotOn]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}


const styles = StyleSheet.create({
  infoBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.24)",
  },
  infoBtnText: {
    color: COLORS.accent,
    fontSize: 12,
    fontWeight: "700",
  },
  tabBar: {
    flexDirection: "row",
    gap: 6,
    backgroundColor: COLORS.surfaceDark,
    borderRadius: RADIUS.pill,
    padding: 4,
    marginBottom: SPACING.lg,
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
  },
  tabItemOn: {
    backgroundColor: "rgba(255, 255, 255, 0.11)",
  },
  tabText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: "700",
  },
  tabTextOn: {
    color: COLORS.accent,
  },
  emptyWrap: {
    paddingVertical: 24,
    alignItems: "center",
  },
  empty: {
    color: COLORS.textSecondary,
    fontSize: 14,
    textAlign: "center",
  },
  emptySub: {
    color: COLORS.textMuted,
    fontSize: 12,
    textAlign: "center",
    marginTop: 6,
  },
  accountBox: {
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.24)",
    padding: 14,
    gap: 6,
    marginBottom: 10,
  },
  accountHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  accountLabel: {
    color: COLORS.accent,
    fontSize: 13,
    fontWeight: "800",
  },
  accountValue: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  passCard: {
    backgroundColor: COLORS.surfaceDark,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 12,
    marginBottom: 10,
  },
  passTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  passType: {
    color: COLORS.accent,
    fontSize: 15,
    fontWeight: "800",
  },
  passClass: {
    flex: 1,
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: "600",
  },
  statRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 16,
  },
  stat: { gap: 2 },
  statLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: "600",
  },
  statValue: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  statValueHi: { color: COLORS.accent, fontSize: 16, fontWeight: "800" },
  guideSection: {
    backgroundColor: COLORS.surfaceDark,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    marginBottom: 10,
  },
  guideTitle: {
    color: COLORS.accent,
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 8,
  },
  guideSubtitle: {
    color: COLORS.textMuted,
    fontSize: 12,
    marginTop: -2,
    marginBottom: 8,
  },
  guideBody: {
    color: COLORS.text,
    fontSize: 13,
    lineHeight: 20,
  },
  planLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 7,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  planThumb: {
    width: 40,
    height: 40,
    borderRadius: 8,
    marginRight: 10,
    backgroundColor: COLORS.surface,
  },
  planName: { color: COLORS.text, fontSize: 13, fontWeight: "700" },
  planSummary: {
    color: COLORS.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  planPrice: {
    color: COLORS.accent,
    fontSize: 14,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  ruleLine: { flexDirection: "row", alignItems: "center", gap: 6 },
  ruleText: { color: COLORS.warning, fontSize: 12, fontWeight: "700" },
  guideImage: {
    width: "100%",
    height: 420,
    borderRadius: 10,
    marginTop: 10,
    backgroundColor: COLORS.surface,
  },
  sliderWrap: { marginBottom: 14 },
  dotsRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
    marginTop: 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.border,
  },
  dotOn: {
    backgroundColor: COLORS.primary,
    width: 18,
  },
  hourGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  hourRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 3,
    width: "48%",
  },
  hourDay: {
    width: 40,
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: "700",
  },
  hourVal: { flex: 1, color: COLORS.text, fontSize: 13 },
  actionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4,
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceDark,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
  },
  actionText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: "700",
  },
});
