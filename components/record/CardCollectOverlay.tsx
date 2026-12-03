import { Image } from "expo-image";
import React, { useEffect, useRef } from "react";
import { Animated, Dimensions, Easing, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { COLORS } from "../../constants/Colors";
import { SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { getAsanaThumbnailSource } from "../../lib/asanaImages";
import { CARD_GOAL } from "../../lib/cards";
import { haptics } from "../../lib/haptics";

export type CollectedInfo = {
  nameKr: string;
  nameEn?: string | null;
  imageNumber?: string | null;
  /** 이 카드까지 포함해 모은 서로 다른 카드 수 */
  count: number;
  /** 처음 모은 카드인지 (아니면 글만 한 편 더 쌓인 것) */
  isNew: boolean;
};

interface Props {
  info: CollectedInfo | null;
  /** 장면이 끝나고 화면을 닫을 때 */
  onDone: () => void;
}

const W = Math.min(Dimensions.get("window").width * 0.62, 260);
const H = Math.round(W * 1.34);

// 카드를 모으는 장면: 뒷면으로 나타난 카드가 뒤집히며 오늘의 아사나가 보이고,
// 몇 번째 카드인지 알려 준 뒤, 누르면 아래(수집판 쪽)로 내려가며 사라진다.
export function CardCollectOverlay({ info, onDone }: Props) {
  const backdrop = useRef(new Animated.Value(0)).current;
  const appear = useRef(new Animated.Value(0)).current; // 카드 등장 (크기)
  const flip = useRef(new Animated.Value(0)).current; // 0 = 뒷면, 1 = 앞면
  const text = useRef(new Animated.Value(0)).current;
  const leave = useRef(new Animated.Value(0)).current; // 0 = 제자리, 1 = 내려가며 사라짐
  const leaving = useRef(false);

  useEffect(() => {
    if (!info) return;
    leaving.current = false;
    backdrop.setValue(0);
    appear.setValue(0);
    flip.setValue(0);
    text.setValue(0);
    leave.setValue(0);
    Animated.sequence([
      Animated.parallel([
        Animated.timing(backdrop, { toValue: 1, duration: 220, useNativeDriver: true }),
        // (spring 은 완전히 멈출 때까지 다음 동작이 시작되지 않아 뒤집히기 전에 오래 멈춘다)
        Animated.timing(appear, {
          toValue: 1,
          duration: 320,
          easing: Easing.out(Easing.back(1.4)),
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(260),
      Animated.timing(flip, {
        toValue: 1,
        duration: 620,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      haptics.success();
      Animated.timing(text, { toValue: 1, duration: 280, useNativeDriver: true }).start();
    });
  }, [info, backdrop, appear, flip, text, leave]);

  const close = () => {
    if (leaving.current) return;
    leaving.current = true;
    Animated.parallel([
      Animated.timing(leave, { toValue: 1, duration: 320, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
      Animated.timing(backdrop, { toValue: 0, duration: 320, useNativeDriver: true }),
      Animated.timing(text, { toValue: 0, duration: 140, useNativeDriver: true }),
    ]).start(() => onDone());
  };

  if (!info) return null;
  const thumb = getAsanaThumbnailSource(info.imageNumber ?? null);

  const cardMove = {
    opacity: leave.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
    transform: [
      { translateY: leave.interpolate({ inputRange: [0, 1], outputRange: [0, 260] }) },
      {
        scale: Animated.multiply(
          appear.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }),
          leave.interpolate({ inputRange: [0, 1], outputRange: [1, 0.35] }),
        ),
      },
    ],
  };
  const backFace = {
    transform: [
      { perspective: 1000 },
      { rotateY: flip.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] }) },
    ],
  };
  const frontFace = {
    transform: [
      { perspective: 1000 },
      { rotateY: flip.interpolate({ inputRange: [0, 1], outputRange: ["180deg", "360deg"] }) },
    ],
  };

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      <Pressable style={styles.root} onPress={close}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: backdrop }]} />

        <Animated.View style={[styles.cardBox, cardMove as any]}>
          {/* 뒷면 */}
          <Animated.View style={[styles.face, styles.back, backFace as any]}>
            <Image
              source={require("../../assets/images/icon.png")}
              style={styles.backLogo}
              contentFit="contain"
            />
          </Animated.View>
          {/* 앞면 */}
          <Animated.View style={[styles.face, styles.front, frontFace as any]}>
            <View style={styles.imgWrap}>
              {thumb ? <Image source={thumb} style={styles.img} contentFit="contain" /> : null}
            </View>
            <Text style={styles.nameKr} numberOfLines={1}>
              {info.nameKr}
            </Text>
            {info.nameEn ? (
              <Text style={styles.nameEn} numberOfLines={1}>
                {info.nameEn}
              </Text>
            ) : null}
          </Animated.View>
        </Animated.View>

        <Animated.View
          style={[
            styles.textBox,
            {
              opacity: text,
              transform: [{ translateY: text.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
            },
          ]}
        >
          <Text style={styles.headline}>
            {info.isNew ? `${info.count}번째 카드를 모았어요` : "글이 한 편 더 쌓였어요"}
          </Text>
          <Text style={styles.sub}>
            {info.count} / {CARD_GOAL}장
          </Text>
          <Text style={styles.hint}>화면을 누르면 닫혀요</Text>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: "center", justifyContent: "center" },
  backdrop: { backgroundColor: "rgba(0,0,0,0.88)" },
  cardBox: { width: W, height: H },
  face: {
    position: "absolute",
    width: W,
    height: H,
    borderRadius: 18,
    backfaceVisibility: "hidden",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  // 로고 이미지의 바탕이 검정이라 카드 뒷면도 같은 검정으로 맞춘다
  back: { backgroundColor: "#000000", borderWidth: 1, borderColor: "#2E2C2C" },
  backLogo: { width: W * 0.62, height: W * 0.62 },
  front: { backgroundColor: "#F5F0E8", padding: 16 },
  imgWrap: { flex: 1, width: "100%", alignItems: "center", justifyContent: "center" },
  img: { width: "100%", height: "100%" },
  nameKr: { color: "#2D2421", fontSize: 18, fontFamily: "Georgia", marginTop: 8 },
  nameEn: {
    color: "#7B6F65",
    fontSize: 10,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    fontFamily: FONT.sansSemiBold,
    marginTop: 3,
  },
  textBox: { alignItems: "center", marginTop: SPACING.xxl },
  headline: { color: COLORS.text, fontSize: 20, fontFamily: FONT.sansBold },
  sub: { color: COLORS.textSecondary, fontSize: 14, fontFamily: FONT.sans, marginTop: 6 },
  hint: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONT.sansRegular, marginTop: SPACING.xl },
});
