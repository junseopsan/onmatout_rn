import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "../../components/ui/Button";
import { DetailHeader } from "../../components/ui/DetailHeader";
import { PillInput } from "../../components/ui/PillInput";
import { COLORS } from "../../constants/Colors";
import { SPACING } from "../../constants/Design";
import { TEXT } from "../../constants/Typography";
import { useNotification } from "../../contexts/NotificationContext";
import { worryApi, worryErrorMessage } from "../../lib/api/worry";
import { RootStackParamList } from "../../navigation/types";

type Nav = NativeStackNavigationProp<RootStackParamList>;

const MAX = 2000;

// 함께 나누기: 익명으로 고민 올리기
export default function WorryWriteScreen() {
  const navigation = useNavigation<Nav>();
  const { showSnackbar } = useNotification();
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const trimmed = body.trim();
  const canSave = trimmed.length >= 5 && !saving;

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      const id = await worryApi.createPost(trimmed);
      showSnackbar("고민을 올렸어요.", "success");
      navigation.replace("WorryPost", { postId: id });
    } catch (e) {
      showSnackbar(worryErrorMessage(e), "error");
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <DetailHeader onBack={() => navigation.goBack()} title="고민 나누기" serif={false} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <PillInput
            placeholder={"요가하면서 생긴 고민을 편하게 적어 주세요.\n예: 다른 사람과 자꾸 비교하게 돼요."}
            value={body}
            onChangeText={setBody}
            multiline
            maxLength={MAX}
            autoFocus
          />
          <Text style={styles.count}>
            {body.length}/{MAX}
          </Text>
          <View style={styles.notice}>
            <Text style={styles.noticeText}>
              이름 없이 {"\"익명의 수련자\""}로 올라가요. 다른 사용자와 선생님이 댓글을 달 수 있어요.
            </Text>
            <Text style={styles.noticeText}>
              이름, 연락처, 요가원처럼 나를 알 수 있는 정보는 적지 말아 주세요.
            </Text>
            <Text style={styles.noticeText}>
              비방이나 거친 말은 신고되면 숨겨지고, 운영 정책에 따라 이용이 제한될 수 있어요.
            </Text>
          </View>
        </ScrollView>
        <View style={styles.submitWrap}>
          <Button title="올리기" onPress={save} loading={saving} disabled={!canSave} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.lg, gap: SPACING.sm },
  count: { ...TEXT.caption, color: COLORS.textMuted, textAlign: "right" },
  notice: { gap: 6, marginTop: SPACING.md },
  noticeText: { ...TEXT.caption, color: COLORS.textSecondary },
  submitWrap: { padding: SPACING.lg },
});
