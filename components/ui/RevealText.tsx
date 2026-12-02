import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, StyleProp, Text, TextStyle } from "react-native";

interface Props {
  text: string;
  /** false 면 처음부터 전부 보여 준다 (지난 대화 등) */
  animate?: boolean;
  style?: StyleProp<TextStyle>;
  /** 문장이 하나 더 보일 때마다 (목록을 아래로 따라 내릴 때 쓴다) */
  onStep?: () => void;
  onDone?: () => void;
}

// 글을 문장 단위로 나눈다. 줄바꿈과 문장 끝의 공백은 앞 조각에 붙여 둔다.
export function splitSentences(text: string): string[] {
  const parts = text.match(/[^.!?\n]+[.!?]*[ \t]*\n*|\n+/g);
  return parts && parts.length > 0 ? parts : [text];
}

// 답이 한꺼번에 나타나지 않고, 쓰는 것처럼 문장 하나씩 떠오르게 보여 준다.
export function RevealText({ text, animate = true, style, onStep, onDone }: Props) {
  const parts = useMemo(() => splitSentences(text), [text]);
  const [shown, setShown] = useState(animate ? 1 : parts.length);
  const fades = useRef<Animated.Value[]>([]);
  if (fades.current.length !== parts.length) {
    fades.current = parts.map((_, i) => new Animated.Value(!animate || i === 0 ? 1 : 0));
  }
  const onStepRef = useRef(onStep);
  const onDoneRef = useRef(onDone);
  onStepRef.current = onStep;
  onDoneRef.current = onDone;

  useEffect(() => {
    if (!animate) return;
    if (shown >= parts.length) {
      onDoneRef.current?.();
      return;
    }
    // 앞 문장이 길수록 조금 더 머문다 (읽는 속도에 맞춤)
    const prevLen = parts[shown - 1]?.trim().length ?? 0;
    const wait = Math.min(900, 260 + prevLen * 9);
    const timer = setTimeout(() => {
      setShown((n) => n + 1);
      Animated.timing(fades.current[shown], { toValue: 1, duration: 280, useNativeDriver: true }).start();
      onStepRef.current?.();
    }, wait);
    return () => clearTimeout(timer);
  }, [shown, parts, animate]);

  return (
    <Text style={style}>
      {parts.slice(0, shown).map((p, i) => (
        <Animated.Text key={i} style={{ opacity: fades.current[i] }}>
          {p}
        </Animated.Text>
      ))}
    </Text>
  );
}
