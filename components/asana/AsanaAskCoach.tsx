import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { COLORS } from "../../constants/Colors";
import { RADIUS, SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { useAuth } from "../../hooks/useAuth";
import { haptics } from "../../lib/haptics";
import { RootStackParamList } from "../../navigation/types";
import { AlertDialog } from "../ui/AlertDialog";
import { Button } from "../ui/Button";
import { PillInput } from "../ui/PillInput";

type Nav = NativeStackNavigationProp<RootStackParamList>;

interface Props {
  asanaName: string;
}

// 화면에 보이는 글과, 코치에게 실제로 보내는 질문(아사나 이름 포함)
const PRESETS: { label: string; ask: (name: string) => string }[] = [
  {
    label: "정렬에서 가장 중요한 점은 무엇인가요?",
    ask: (n) => `${n} 정렬에서 가장 중요한 점은 무엇인가요?`,
  },
  {
    label: "자주 하는 실수와 고치는 방법을 알려 주세요",
    ask: (n) => `${n} 할 때 자주 하는 실수와 고치는 방법을 알려 주세요`,
  },
  {
    label: "어려울 때 할 수 있는 쉬운 변형이 있나요?",
    ask: (n) => `${n} 동작이 어려울 때 할 수 있는 쉬운 변형이 있나요?`,
  },
];

// 아사나 상세 아래쪽: 이 동작에 대해 수련 코치에게 물어본다.
// 자주 묻는 질문을 누르거나 직접 적으면, 그 질문을 들고 코치 대화로 넘어간다.
export function AsanaAskCoach({ asanaName }: Props) {
  const navigation = useNavigation<Nav>();
  const { isAuthenticated } = useAuth();
  const [text, setText] = useState("");

  const ask = (question: string) => {
    if (!question.trim()) return;
    if (!isAuthenticated) {
      AlertDialog.login(
        () => navigation.navigate("Auth"),
        () => {},
      );
      return;
    }
    haptics.select();
    setText("");
    navigation.navigate("YogaAiAssistant", { initialQuestion: question.trim() });
  };

  const askTyped = () => {
    if (text.trim()) ask(`${asanaName}에 대해 궁금해요. ${text.trim()}`);
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>이 동작이 궁금하다면</Text>
      <Text style={styles.sub}>수련 코치가 내 수련 기록과 몸 상태를 함께 보고 답해요.</Text>

      <View style={styles.list}>
        {PRESETS.map((p) => (
          <TouchableOpacity
            key={p.label}
            style={styles.row}
            onPress={() => ask(p.ask(asanaName))}
            activeOpacity={0.7}
          >
            <Text style={styles.rowText}>{p.label}</Text>
            <Ionicons name="chevron-forward" size={14} color={COLORS.textMuted} />
          </TouchableOpacity>
        ))}
      </View>

      <PillInput
        value={text}
        onChangeText={setText}
        placeholder="직접 물어보기"
        maxLength={200}
        returnKeyType="send"
        onSubmitEditing={askTyped}
        containerStyle={{ marginTop: SPACING.md }}
      />
      <Button
        title="코치에게 물어보기"
        onPress={askTyped}
        disabled={text.trim().length === 0}
        fullWidth
        style={{ marginTop: SPACING.sm }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: SPACING.xl },
  title: { color: COLORS.text, fontSize: 18, fontFamily: FONT.sansBold },
  sub: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontFamily: FONT.sansRegular,
    lineHeight: 19,
    marginTop: 6,
  },
  list: { marginTop: SPACING.md, gap: SPACING.sm },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowText: { flex: 1, color: COLORS.text, fontSize: 14, fontFamily: FONT.sans },
});
