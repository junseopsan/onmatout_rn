import { Ionicons } from "@expo/vector-icons";
import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import { Image } from "expo-image";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Animated,
  AppState,
  Dimensions,
  ScrollView as RNScrollView,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, ScrollView, Text, XStack, YStack } from "tamagui";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AsanaCards } from "../../components/asana/AsanaCards";
import { AsanaMyCard } from "../../components/asana/AsanaMyCard";
import { FigureThemeSwitch } from "../../components/asana/FigureThemeSwitch";
import { AsanaCoachSheet } from "../../components/asana/AsanaCoachSheet";
import { AlertDialog } from "../../components/ui/AlertDialog";
import { useAuth } from "../../hooks/useAuth";
import { COLORS } from "../../constants/Colors";
import { CATEGORIES } from "../../constants/categories";
import { useNotification } from "../../contexts/NotificationContext";
import { useAsanaCardSlides, useAsanaDetail } from "../../hooks/useAsanas";
import { haptics } from "../../lib/haptics";
import { RootStackParamList } from "../../navigation/types";
import { getAsanaFullImageSource, getAsanaThumbnailSource } from "../../lib/asanaImages";
import { ASANA_DETAIL_IMAGES } from "./detailImages";
import { StatusBar } from "expo-status-bar";
import { LoadingDots } from "../../components/ui/LoadingDots";

const { width: screenWidth } = Dimensions.get("window");
const imageHeight = screenWidth * 0.85; // 화면 너비의 85% 높이로 증가

// 앱용 카드 이미지(960x880): 카드 뒷면에서 그림과 점, 화살표만 잘라 바탕을 앱 바탕색으로 맞춘 것
const CARD_IMG_H = imageHeight - 44;
const CARD_IMG_W = Math.round((CARD_IMG_H * 960) / 880);

// 공개 전 카드에 붙는 문구. 날짜가 없거나 이미 지났으면 "곧 공개"
const openDateLabel = (d: string | null) => {
  if (!d) return "곧 공개";
  const [y, m, day] = d.split("-").map(Number);
  const date = new Date(y, m - 1, day);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (date.getTime() < today.getTime()) return "곧 공개";
  const year = y !== today.getFullYear() ? `${y}년 ` : "";
  return `${year}${m}월 ${day}일 공개`;
};

type AsanaDetailRouteProp = RouteProp<RootStackParamList, "AsanaDetail">;

// 공통으로 사용할 Shimmer 스켈레톤 컴포넌트
const ShimmerSkeleton: React.FC<{ style?: ViewStyle }> = ({ style }) => {
  const shimmerAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(shimmerAnim, {
        toValue: 1,
        duration: 1200,
        useNativeDriver: true,
      })
    );
    loop.start();

    return () => {
      loop.stop();
    };
  }, [shimmerAnim]);

  const translateX = shimmerAnim.interpolate({
    inputRange: [0, 1],
    // 화면 전체를 기준으로 넉넉하게 좌 → 우로 이동하도록 설정
    outputRange: [-screenWidth, screenWidth],
  });

  return (
    <View
      style={[
        {
          backgroundColor: "#f0f0f0",
          borderRadius: 8,
          overflow: "hidden",
        },
        style,
      ]}
    >
      <Animated.View
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          bottom: 0,
          // 컨테이너보다 조금 넓게 해서 양 끝까지 자연스럽게 흐르게 함
          width: "60%",
          transform: [{ translateX }],
          backgroundColor: "#e6e6e6",
          opacity: 0.85,
        }}
      />
    </View>
  );
};

export default function AsanaDetailScreen() {
  const route = useRoute<AsanaDetailRouteProp>();
  const navigation = useNavigation<any>();
  const { showSnackbar } = useNotification();
  const { id, fromCard = false } = route.params;
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const { isAuthenticated } = useAuth();
  // 그림 보기 방식 (어두운 배경 / 밝은 배경). 고른 값은 기기에 기억한다.
  // lightFigure: 화면에 적용된 색. switchLight: 스위치 손잡이 위치 (누르는 즉시 움직인다)
  const [lightFigure, setLightFigure] = useState(false);
  const [switchLight, setSwitchLight] = useState(false);
  // 바탕색은 서서히 바뀌고(0 = 어두움, 1 = 밝음), 내용은 잠깐 흐려졌다가 새 색으로 다시 나타난다.
  const themeAnim = useRef(new Animated.Value(0)).current;
  const contentFade = useRef(new Animated.Value(1)).current;
  const switching = useRef(false);
  useEffect(() => {
    AsyncStorage.getItem("asana.detail.lightFigure")
      .then((v) => {
        const on = v === "1";
        setLightFigure(on);
        setSwitchLight(on);
        themeAnim.setValue(on ? 1 : 0);
      })
      .catch(() => undefined);
  }, [themeAnim]);
  const toggleFigure = () => {
    if (switching.current) return;
    switching.current = true;
    haptics.select();
    const next = !lightFigure;
    setSwitchLight(next);
    AsyncStorage.setItem("asana.detail.lightFigure", next ? "1" : "0").catch(() => undefined);
    Animated.timing(themeAnim, { toValue: next ? 1 : 0, duration: 360, useNativeDriver: false }).start();
    Animated.timing(contentFade, { toValue: 0, duration: 140, useNativeDriver: true }).start(() => {
      setLightFigure(next);
      Animated.timing(contentFade, { toValue: 1, duration: 220, useNativeDriver: true }).start(() => {
        switching.current = false;
      });
    });
  };
  // 밝게 보기를 켜면 그림만이 아니라 이 화면 전체가 흰 바탕, 검은 글씨로 바뀐다
  const pal = lightFigure
    ? { bg: "#FFFFFF", text: "#111111", sub: "#6B6B6B", muted: "#9A9A9A" }
    : { bg: COLORS.background, text: COLORS.text, sub: COLORS.textSecondary, muted: COLORS.textMuted };
  // 바탕은 맨 바깥의 움직이는 색이 맡으므로 안쪽 영역은 투명하게 둔다
  const figureBg = "transparent";
  const animatedBg = themeAnim.interpolate({ inputRange: [0, 1], outputRange: [COLORS.background, "#FFFFFF"] });
  const [coachOpen, setCoachOpen] = useState(false);
  const openCoach = () => {
    if (!isAuthenticated) {
      AlertDialog.login(
        () => navigation.navigate("Auth"),
        () => {},
      );
      return;
    }
    haptics.select();
    setCoachOpen(true);
  };
  const scrollRef = useRef<RNScrollView | null>(null);

  // 텍스트(이름/산스크리트어/의미)를 탭하면 클립보드로 복사.
  const copyText = useCallback(
    async (value?: string | null) => {
      const text = (value ?? "").trim();
      if (!text) return;
      try {
        await Clipboard.setStringAsync(text);
        haptics.success();
        showSnackbar("클립보드에 복사했어요", "success");
      } catch {
        showSnackbar("복사하지 못했어요", "error");
      }
    },
    [showSnackbar],
  );

  // React Query로 아사나 상세 데이터 가져오기
  const {
    data: asana,
    isLoading: loading,
    isError,
    error,
    refetch,
  } = useAsanaDetail(id);

  // 포그라운드 복귀 시 데이터 리프레시
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextAppState) => {
      if (
        AppState.currentState.match(/inactive|background/) &&
        nextAppState === "active"
      ) {
        console.log("[아사나 상세] 포그라운드 복귀 - 데이터 리프레시");
        // 포그라운드 복귀 시 데이터 강제 리프레시
        refetch().catch((err) => {
          console.log("[아사나 상세] 포그라운드 복귀 리프레시 실패:", err);
        });
      }
    });

    return () => subscription.remove();
  }, [refetch]);

  // 로컬 상세 이미지 배열 (ASANA_DETAIL_IMAGES 없으면 풀/썸네일 폴백)
  const imageSources = useMemo(() => {
    if (!asana?.image_number) return [];
    const key = asana.image_number.padStart(3, "0");
    const detail = ASANA_DETAIL_IMAGES[key];
    if (detail && detail.length > 0) return detail;
    const full = getAsanaFullImageSource(asana.image_number);
    if (full) return [full];
    const thumb = getAsanaThumbnailSource(asana.image_number);
    if (thumb) return [thumb];
    return [];
  }, [asana?.image_number]);

  const hasImages = imageSources.length > 0;
  // 카드 뒷면(점, 화살표)은 그림 슬라이드 뒤에 붙인다. 공개 전 카드는 흐리게, 공개 예정일과 함께
  const { data: allCardSlides = [] } = useAsanaCardSlides(asana?.id);
  // 공개 전 카드가 여러 장이어도 흐린 슬라이드는 한 장만 보인다
  const cardSlides = useMemo(() => {
    const firstLocked = allCardSlides.findIndex((c) => c.locked);
    return allCardSlides.filter((c, i) => !c.locked || i === firstLocked);
  }, [allCardSlides]);
  const slideCount = imageSources.length + cardSlides.length;

  const goToImage = useCallback(
    (index: number) => {
      if (index >= 0 && index < slideCount && scrollRef.current) {
        scrollRef.current.scrollTo({
          x: index * screenWidth,
          animated: true,
        });
        setCurrentImageIndex(index);
      }
    },
    [slideCount]
  );

  const getLevelText = (level: string) => {
    switch (level) {
      case "1":
        return "초급";
      case "2":
        return "중급";
      case "3":
        return "고급";
      default:
        return "미정";
    }
  };

  const getCategoryLabel = (categoryNameEn: string) => {
    // categories.ts의 CATEGORIES에서 매칭되는 카테고리 찾기
    const category = CATEGORIES[categoryNameEn as keyof typeof CATEGORIES];
    return category?.label || categoryNameEn;
  };

  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.background }}>
        <YStack flex={1} justifyContent="center" alignItems="center">
          <LoadingDots />
        </YStack>
      </SafeAreaView>
    );
  }

  if (isError || (!loading && !asana)) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.background }}>
        <YStack
          flex={1}
          justifyContent="center"
          alignItems="center"
          padding="$6"
        >
          <Text
            fontSize={16}
            color="$error"
            textAlign="center"
            marginBottom="$6"
          >
            {error?.message || "아사나를 찾을 수 없습니다."}
          </Text>
          <Button
            backgroundColor="$primary"
            paddingVertical="$3"
            paddingHorizontal="$6"
            borderRadius="$2"
            onPress={() => navigation.goBack()}
          >
            <Text color="white" fontSize={16} fontWeight="bold">
              뒤로 가기
            </Text>
          </Button>
        </YStack>
      </SafeAreaView>
    );
  }

  return (
    <Animated.View style={{ flex: 1, backgroundColor: animatedBg }}>
    <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
      <StatusBar style={switchLight ? "dark" : "light"} />
      {/* 위쪽 줄: 뒤로 가기와 배경 스위치. 스크롤해도 제자리에 있다 */}
      <View
        style={{
          height: 52,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingLeft: 12,
          paddingRight: 16,
        }}
      >
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}
          accessibilityLabel="뒤로"
        >
          {/* 화살표 색도 바탕과 함께 서서히 바뀌도록 두 장을 겹쳐 둔다 */}
          <Animated.View style={{ position: "absolute", opacity: themeAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>
            <Ionicons name="chevron-back" size={26} color={COLORS.text} />
          </Animated.View>
          <Animated.View style={{ opacity: themeAnim }}>
            <Ionicons name="chevron-back" size={26} color="#111111" />
          </Animated.View>
        </TouchableOpacity>
        {/* 모은 카드에서 들어왔을 때는 머리줄에 아사나 이름 */}
        {fromCard ? (
          <Text
            flex={1}
            textAlign="center"
            numberOfLines={1}
            fontSize={17}
            fontWeight="600"
            color={pal.text}
            marginHorizontal={8}
          >
            {asana?.sanskrit_name_kr ?? ""}
          </Text>
        ) : null}
        <FigureThemeSwitch light={switchLight} onToggle={toggleFigure} />
      </View>
      <Animated.View style={{ flex: 1, opacity: contentFade }}>
      <ScrollView
        flex={1}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: 0 }}
      >
        {/* 이미지 슬라이드 영역: 로컬 상세 이미지 여러 장 또는 스켈레톤 */}
        <YStack height={imageHeight} backgroundColor={figureBg} marginTop={0}>
          {hasImages ? (
            <YStack flex={1} position="relative">
              <RNScrollView
                ref={scrollRef}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={(event) => {
                  const offsetX = event.nativeEvent.contentOffset.x;
                  const index = Math.round(offsetX / screenWidth);
                  setCurrentImageIndex(index);
                }}
              >
                {imageSources.map((source, index) => (
                  <YStack
                    key={index}
                    width={screenWidth}
                    height={imageHeight}
                    justifyContent="center"
                    alignItems="center"
                    backgroundColor={figureBg}
                  >
                    <Image
                      source={source}
                      style={{
                        width: "85%",
                        height: "85%",
                        maxWidth: 280,
                        maxHeight: 220,
                      }}
                      contentFit="contain"
                      // 그림은 투명 배경에 선만 있는 이미지라, 선 색만 밝게 칠해 어두운 화면에 맞춘다
                      tintColor={lightFigure ? undefined : COLORS.text}
                      cachePolicy="memory-disk"
                      transition={0}
                    />
                  </YStack>
                ))}
                {cardSlides.map((card) => (
                  <YStack
                    key={card.url}
                    width={screenWidth}
                    height={imageHeight}
                    justifyContent="center"
                    alignItems="center"
                    backgroundColor={figureBg}
                  >
                    {/* 바탕이 어두운 이미지라 색을 덧칠하지 않는다 */}
                    <View
                      style={{
                        width: CARD_IMG_W,
                        height: CARD_IMG_H,
                        marginBottom: 28,
                        overflow: "hidden",
                      }}
                    >
                      <Image
                        source={{ uri: card.url }}
                        style={{ width: "100%", height: "100%" }}
                        contentFit="contain"
                        blurRadius={card.locked ? 14 : 0}
                        cachePolicy="memory-disk"
                        transition={150}
                      />
                      {card.locked ? (
                        <View
                          style={{
                            position: "absolute",
                            top: 0,
                            left: 0,
                            right: 0,
                            bottom: 0,
                            alignItems: "center",
                            justifyContent: "center",
                            backgroundColor: "rgba(10,10,10,0.35)",
                            gap: 6,
                          }}
                        >
                          <Ionicons name="lock-closed-outline" size={20} color={COLORS.white} />
                          <Text color={COLORS.white} fontSize={15} fontWeight="600">
                            {openDateLabel(card.openDate)}
                          </Text>
                          <Text color="rgba(255,255,255,0.7)" fontSize={12}>
                            힘을 주는 곳과 방향을 담은 카드예요
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </YStack>
                ))}
              </RNScrollView>

              {/* 슬라이드 인디케이터 */}
              {slideCount > 1 && (
                <XStack
                  position="absolute"
                  bottom={20}
                  left={0}
                  right={0}
                  justifyContent="center"
                  alignItems="center"
                  paddingHorizontal="$5"
                >
                  <XStack gap="$2">
                    {Array.from({ length: slideCount }).map((_, index: number) => (
                      <TouchableOpacity
                        key={index}
                        onPress={() => goToImage(index)}
                        activeOpacity={0.7}
                      >
                        <YStack
                          width={10}
                          height={10}
                          borderRadius="$10"
                          backgroundColor={
                            currentImageIndex === index
                              ? lightFigure
                                ? "#111111"
                                : COLORS.text
                              : lightFigure
                                ? "rgba(0,0,0,0.25)"
                                : "rgba(255,255,255,0.3)"
                          }
                        />
                      </TouchableOpacity>
                    ))}
                  </XStack>
                </XStack>
              )}
            </YStack>
          ) : (
            <YStack
              flex={1}
              justifyContent="center"
              alignItems="center"
              backgroundColor={figureBg}
            >
              <ShimmerSkeleton
                style={{
                  width: "100%",
                  height: "100%",
                }}
              />
            </YStack>
          )}
        </YStack>

        {/* 내용 영역 */}
        <YStack padding="$6" backgroundColor="transparent">
          {/* 모은 카드에서 들어왔으면 영문 이름과 분류만 짧게 보이고, 내가 쓴 글이 이어진다 */}
          {fromCard ? (
            <>
              <XStack alignItems="baseline" gap={10} marginBottom="$5">
                <Text fontSize={17} color={pal.sub} fontStyle="italic" flexShrink={1} numberOfLines={1}>
                  {asana?.sanskrit_name_en ?? ""}
                </Text>
                {asana?.category_key ? (
                  <Text fontSize={13} color={pal.muted}>
                    {getCategoryLabel(asana.category_key)}
                  </Text>
                ) : null}
              </XStack>
              {asana?.id ? (
                <AsanaMyCard asana={asana as any} light={lightFigure} showTitle={false} />
              ) : null}
            </>
          ) : (
            <>
          <XStack alignItems="center" justifyContent="space-between" marginBottom="$3">
            <XStack alignItems="center" gap="$1" flex={1}>
              <Ionicons name="copy-outline" size={12} color={pal.muted} />
              <Text fontSize={12} color={pal.muted}>
                이름이나 의미를 탭하면 복사돼요
              </Text>
            </XStack>
            {/* AI 에게 이 동작 묻기: 누르면 대화 시트가 열린다 */}
            {asana?.sanskrit_name_kr ? (
              <XStack
                alignItems="center"
                gap={4}
                paddingHorizontal={11}
                height={32}
                borderRadius={16}
                backgroundColor={COLORS.primary}
                pressStyle={{ opacity: 0.8 }}
                onPress={openCoach}
                accessibilityRole="button"
                accessibilityLabel="AI에게 이 동작 물어보기"
              >
                <Ionicons name="sparkles" size={13} color={COLORS.white} />
                <Text fontSize={13} fontWeight="800" color={COLORS.white}>
                  AI
                </Text>
              </XStack>
            ) : null}
          </XStack>

          {/* 제목 섹션 */}
          <YStack marginBottom="$8">
            {/* 아사나 이름과 난이도 */}
            <XStack
              justifyContent="space-between"
              alignItems="center"
              marginBottom="$3"
            >
              <Text
                fontSize={22}
                fontWeight="800"
                color={pal.text}
                flex={1}
                onPress={() => copyText(asana?.sanskrit_name_kr)}
                pressStyle={{ opacity: 0.6 }}
              >
                {asana?.sanskrit_name_kr || "아사나"}
              </Text>
              <Text fontSize={14} fontWeight="700" color={pal.sub}>
                {getLevelText(asana?.level || "1")}
              </Text>
            </XStack>

            <Text
              fontSize={18}
              color={pal.sub}
              fontStyle="italic"
              marginBottom="$4"
              onPress={() => copyText(asana?.sanskrit_name_en)}
              pressStyle={{ opacity: 0.6 }}
            >
              {asana?.sanskrit_name_en || ""}
            </Text>

            {/* 정보 섹션 */}
            <YStack gap="$6" marginBottom="$8">
              {/* 카테고리 */}
              <YStack>
                <Text
                  fontSize={14}
                  fontWeight="600"
                  color={pal.sub}
                  marginBottom="$2"
                >
                  카테고리
                </Text>
                <Text fontSize={16} color={pal.text} fontWeight="500">
                  {asana?.category_key &&
                  asana.category_key !== "nan" &&
                  asana.category_key !== "" &&
                  asana.category_key !== null
                    ? getCategoryLabel(asana.category_key)
                    : "정보 없음"}
                </Text>
              </YStack>

              {/* 산스크리트어 */}
              {(asana as any)?.sanskrit_name && (
                <YStack>
                  <Text
                    fontSize={14}
                    fontWeight="600"
                    color={pal.sub}
                    marginBottom="$2"
                  >
                    산스크리트어
                  </Text>
                  <Text
                    fontSize={20}
                    color={pal.text}
                    fontWeight="500"
                    onPress={() => copyText((asana as any).sanskrit_name)}
                    pressStyle={{ opacity: 0.6 }}
                  >
                    {(asana as any).sanskrit_name}
                  </Text>
                </YStack>
              )}

              {/* 아사나 의미 */}
              {asana?.asana_meaning && (
                <YStack>
                  <Text
                    fontSize={14}
                    fontWeight="600"
                    color={pal.sub}
                    marginBottom="$2"
                  >
                    아사나 의미
                  </Text>
                  <Text
                    fontSize={16}
                    color={pal.text}
                    fontWeight="500"
                    onPress={() => copyText(asana.asana_meaning)}
                    pressStyle={{ opacity: 0.6 }}
                  >
                    {asana.asana_meaning}
                  </Text>
                </YStack>
              )}
            </YStack>
          </YStack>
            </>
          )}

          {/* 내 카드: 이 아사나로 쓴 글, 오늘의 카드로 쓰기 */}
          {!fromCard && asana?.id ? <AsanaMyCard asana={asana as any} light={lightFigure} /> : null}

          {/* 아사나 카드 (인스타그램에 게시된 카드가 있는 아사나만) */}
          {asana?.id ? <AsanaCards asanaId={asana.id} light={lightFigure} /> : null}

          {/* 효과 */}
          {asana?.effect && (
            <YStack marginBottom="$8">
              <Text
                fontSize={20}
                fontWeight="700"
                color={pal.text}
                marginBottom="$4"
              >
                효과
              </Text>
              <Text fontSize={16} color={pal.sub} lineHeight={26}>
                {asana.effect}
              </Text>
            </YStack>
          )}

          {/* 하단 여백 (너무 넓지 않게 적당히만 추가) */}
          <YStack height={60} />
        </YStack>
      </ScrollView>
      </Animated.View>
      {asana?.sanskrit_name_kr ? (
        <AsanaCoachSheet
          visible={coachOpen}
          onClose={() => setCoachOpen(false)}
          asanaName={asana.sanskrit_name_kr}
        />
      ) : null}
    </SafeAreaView>
    </Animated.View>
  );
}
