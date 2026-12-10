import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useEffect, useRef, useState } from "react";
import {
  Dimensions,
  Image,
  ImageSourcePropType,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "../components/ui/Button";
import { COLORS } from "../constants/Colors";
import { SPACING } from "../constants/Design";
import { FONT } from "../constants/Typography";
import { markOnboardingSeen } from "../lib/onboarding";
import { RootStackParamList } from "../navigation/types";
import { useAuthStore } from "../stores/authStore";

type Nav = NativeStackNavigationProp<RootStackParamList>;

const { width } = Dimensions.get("window");

// 그림은 모두 아사나 카드 뒷면의 흰 선 그림에서 가져왔다 (로그인 화면과 같은 느낌)
const IMG = {
  figures: require("../images/onboarding/figures.jpg"),
  card: require("../images/onboarding/card_back.jpg"),
  fig031: require("../images/onboarding/fig_031.png"),
  fig006: require("../images/onboarding/fig_006.png"),
  fig001: require("../images/onboarding/fig_001.png"),
};

type Slide = {
  key: "welcome" | "card" | "record" | "talk";
  kicker: string;
  title: string;
  desc: string;
};

const SLIDES: Slide[] = [
  {
    key: "welcome",
    kicker: "ONMATOUT",
    title: "매트 위의 하루를\n기록해요",
    desc: "아사나를 익히고, 수련을 남기고,\n요가 고민을 편하게 나누는 곳이에요.",
  },
  {
    key: "card",
    kicker: "아사나 카드",
    title: "그림으로 익히는\n아사나",
    desc: "180여 개 아사나를 카드로 보고,\n어디에 힘을 주는지 점과 화살표로 익혀요.",
  },
  {
    key: "record",
    kicker: "수련 기록",
    title: "오늘의 수련을\n남겨요",
    desc: "한 아사나와 느낌을 적어 두면\n쌓인 기록으로 나의 흐름을 돌아볼 수 있어요.",
  },
  {
    key: "talk",
    kicker: "요가톡",
    title: "고민은 익명으로,\nAI와도 상의해요",
    desc: "말 못 한 요가 고민을 이름 없이 나누고,\n내 기록을 아는 AI에게도 물어보세요.",
  },
];

export default function OnboardingScreen() {
  const navigation = useNavigation<Nav>();
  const scrollRef = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);

  const isLast = index === SLIDES.length - 1;
  const userId = useAuthStore((st) => st.user?.id);

  // 화면을 연 것만으로 본 것으로 남긴다 (건너뛰기를 눌러도 다시 뜨지 않게)
  useEffect(() => {
    if (userId) markOnboardingSeen(userId);
  }, [userId]);

  const finish = () => {
    // 설정에서 미리보기로 진입(스택에 이전 화면 있음) → 뒤로가기.
    // 가입 직후 진입(스택 초기화됨) → 앱으로 이동.
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.reset({ index: 0, routes: [{ name: "TabNavigator" }] });
  };

  const next = () => {
    if (isLast) {
      finish();
      return;
    }
    scrollRef.current?.scrollTo({ x: width * (index + 1), animated: true });
  };

  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    if (i !== index) setIndex(i);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={styles.skipRow}>
        <TouchableOpacity
          onPress={finish}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Text style={styles.skipText}>건너뛰기</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScrollEnd}
        style={{ flex: 1 }}
      >
        {SLIDES.map((s) => (
          <View key={s.key} style={[styles.slide, { width }]}>
            <View style={styles.visual}>
              <Visual kind={s.key} />
            </View>
            <View style={styles.textBlock}>
              <Text style={styles.kicker}>{s.kicker}</Text>
              <Text style={styles.title}>{s.title}</Text>
              <Text style={styles.desc}>{s.desc}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={styles.dots}>
        {SLIDES.map((s, i) => (
          <View
            key={s.key}
            style={[styles.dot, i === index && styles.dotActive]}
          />
        ))}
      </View>

      <View style={styles.footer}>
        <Button
          title={isLast ? "시작하기" : "다음"}
          size="large"
          onPress={next}
        />
      </View>
    </SafeAreaView>
  );
}

function Visual({ kind }: { kind: Slide["key"] }) {
  switch (kind) {
    case "welcome":
      return (
        <Image
          source={IMG.figures}
          style={{ width, height: (width * 840) / 860 }}
          resizeMode="cover"
        />
      );
    case "card":
      return <CardVisual />;
    case "record":
      return <RecordVisual />;
    case "talk":
      return <TalkVisual />;
  }
}

// 카드 뒷면 한 장과 색 설명
function CardVisual() {
  return (
    <View style={{ alignItems: "center" }}>
      <Image source={IMG.card} style={styles.card} resizeMode="cover" />
      <View style={styles.legend}>
        <LegendDot color="rgb(255,222,83)" label="가볍게" />
        <LegendDot color="rgb(240,120,60)" label="강하게" />
        <LegendArrow color="rgb(64,100,161)" label="뻗는 방향" />
      </View>
    </View>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

function LegendArrow({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendLine, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

// 수련 기록 목록처럼 보이는 예시 세 줄
const SAMPLE_RECORDS: {
  img: ImageSourcePropType;
  date: string;
  title: string;
  sub: string;
}[] = [
  { img: IMG.fig031, date: "12월 7일 (월)", title: "아침 수련", sub: "바즈라아사나 외 5개, 호흡이 길어졌어요" },
  { img: IMG.fig006, date: "12월 5일 (토)", title: "저녁 수련", sub: "아도무카스바나아사나 외 8개" },
  { img: IMG.fig001, date: "12월 3일 (목)", title: "짧은 스트레칭", sub: "타다아사나 외 3개" },
];

function RecordVisual() {
  return (
    <View style={styles.mockList}>
      {SAMPLE_RECORDS.map((r, i) => (
        <View key={r.title} style={[styles.recordRow, { opacity: 1 - i * 0.22 }]}>
          <View style={styles.recordThumb}>
            <Image source={r.img} style={styles.recordFig} resizeMode="contain" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.recordDate}>{r.date}</Text>
            <Text style={styles.recordTitle}>{r.title}</Text>
            <Text style={styles.recordSub} numberOfLines={1}>
              {r.sub}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

// 요가톡 예시: 내 고민, 다른 수련자의 댓글, AI
function TalkVisual() {
  return (
    <View style={styles.mockList}>
      <View style={[styles.bubble, styles.bubbleMe]}>
        <Text style={styles.bubbleMeText}>다른 사람과 자꾸 비교하게 돼요</Text>
      </View>
      <Text style={styles.bubbleWho}>익명의 수련자</Text>
      <View style={[styles.bubble, styles.bubbleOther]}>
        <Text style={styles.bubbleText}>저도 그랬어요. 눈을 감고 하니 편해졌어요</Text>
      </View>
      <Text style={styles.bubbleWho}>AI</Text>
      <View style={[styles.bubble, styles.bubbleOther, styles.bubbleAi]}>
        <Text style={styles.bubbleText}>
          이번 주 기록에 후굴이 많았어요. 오늘은 휴식 자세를 섞어 볼까요?
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  skipRow: {
    height: 44,
    justifyContent: "center",
    alignItems: "flex-end",
    paddingHorizontal: SPACING.lg,
  },
  skipText: { color: COLORS.textSecondary, fontSize: 14, fontFamily: FONT.sansSemiBold },
  slide: { flex: 1 },
  visual: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  textBlock: {
    paddingHorizontal: 28,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xl,
  },
  kicker: {
    color: COLORS.accent,
    fontSize: 13,
    fontFamily: FONT.sansBold,
    letterSpacing: 3,
    marginBottom: SPACING.sm,
  },
  title: {
    color: COLORS.text,
    fontSize: 30,
    fontFamily: FONT.sansBold,
    lineHeight: 40,
    letterSpacing: -0.5,
    marginBottom: SPACING.md,
  },
  desc: {
    color: COLORS.textSecondary,
    fontSize: 16,
    fontFamily: FONT.sansRegular,
    lineHeight: 26,
  },
  card: {
    width: 216,
    height: 288,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  legend: {
    flexDirection: "row",
    gap: SPACING.lg,
    marginTop: SPACING.lg,
  },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendLine: { width: 16, height: 3, borderRadius: 2 },
  legendText: { color: COLORS.textSecondary, fontSize: 12, fontFamily: FONT.sansRegular },
  mockList: { width: "100%", paddingHorizontal: 28, gap: SPACING.sm },
  recordRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
  },
  recordThumb: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceDark,
    alignItems: "center",
    justifyContent: "center",
  },
  recordFig: { width: 44, height: 44 },
  recordDate: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONT.sansRegular },
  recordTitle: { color: COLORS.text, fontSize: 15, fontFamily: FONT.sansBold, marginTop: 2 },
  recordSub: { color: COLORS.textSecondary, fontSize: 13, fontFamily: FONT.sansRegular, marginTop: 2 },
  bubble: {
    maxWidth: "82%",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
  },
  bubbleMe: {
    alignSelf: "flex-end",
    backgroundColor: COLORS.primary,
    borderBottomRightRadius: 6,
    marginBottom: SPACING.sm,
  },
  bubbleOther: {
    alignSelf: "flex-start",
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderBottomLeftRadius: 6,
  },
  bubbleAi: { borderColor: COLORS.accent },
  bubbleWho: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontFamily: FONT.sansSemiBold,
    marginLeft: 4,
    marginTop: 4,
  },
  bubbleMeText: { color: COLORS.white, fontSize: 14, fontFamily: FONT.sansRegular, lineHeight: 20 },
  bubbleText: { color: COLORS.text, fontSize: 14, fontFamily: FONT.sansRegular, lineHeight: 20 },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    marginBottom: SPACING.lg,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.border,
  },
  dotActive: { backgroundColor: COLORS.primary, width: 22 },
  footer: {
    paddingHorizontal: SPACING.gutter,
    paddingBottom: SPACING.lg,
  },
});
