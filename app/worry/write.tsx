import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useEffect, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import {
  Image,
  KeyboardAvoidingView,
  TouchableOpacity,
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
import { RADIUS, SPACING } from "../../constants/Design";
import { TEXT } from "../../constants/Typography";
import { useNotification } from "../../contexts/NotificationContext";
import { worryApi, worryErrorMessage } from "../../lib/api/worry";
import { RootStackParamList } from "../../navigation/types";

type Nav = NativeStackNavigationProp<RootStackParamList>;

const MAX = 2000;
const MAX_PHOTOS = 4;

// 함께 나누기: 익명으로 고민 올리기. postId 가 오면 내 글 고치기.
export default function WorryWriteScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootStackParamList, "WorryWrite">>();
  const editId = route.params?.postId ?? null;
  const { showSnackbar } = useNotification();
  const [body, setBody] = useState("");
  // 입력칸에는 처음 값만 넘긴다. 글자를 칠 때마다 값을 다시 넣어 주면
  // 한글을 조합하는 중에 글자가 깜빡인다 (iOS)
  const [initialBody, setInitialBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [loadingPost, setLoadingPost] = useState(!!editId);

  // 고치기: 지금 글과 사진을 채워 넣는다
  useEffect(() => {
    if (!editId) return;
    let alive = true;
    worryApi
      .getPost(editId)
      .then((p) => {
        if (!alive) return;
        if (!p || !p.is_mine) {
          showSnackbar("지금은 수정할 수 없는 글이에요.", "error");
          navigation.goBack();
          return;
        }
        setBody(p.body);
        setInitialBody(p.body);
        setPhotos(p.photos ?? []);
        setLoadingPost(false);
      })
      .catch(() => {
        if (!alive) return;
        showSnackbar("글을 불러오지 못했어요.", "error");
        navigation.goBack();
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId]);

  const addPhotos = async () => {
    if (uploading) return;
    setUploading(true);
    try {
      const { urls, message } = await worryApi.pickAndUploadPhotos(MAX_PHOTOS - photos.length);
      if (urls.length) setPhotos((prev) => [...prev, ...urls].slice(0, MAX_PHOTOS));
      if (message) showSnackbar(message, "error");
    } catch {
      showSnackbar("사진을 올리지 못했어요.", "error");
    } finally {
      setUploading(false);
    }
  };
  const trimmed = body.trim();
  const canSave = trimmed.length >= 5 && !saving && !uploading && !loadingPost;

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      if (editId) {
        await worryApi.updatePost(editId, trimmed, photos);
        showSnackbar("고민을 수정했어요.", "success");
        navigation.goBack();
        return;
      }
      const id = await worryApi.createPost(trimmed, photos);
      showSnackbar("고민을 올렸어요.", "success");
      navigation.replace("WorryPost", { postId: id });
    } catch (e) {
      showSnackbar(worryErrorMessage(e), "error");
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <DetailHeader onBack={() => navigation.goBack()} title={editId ? "고민 수정" : "고민 나누기"} serif={false} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <PillInput
            placeholder={"요가하면서 생긴 고민을 편하게 적어 주세요.\n예: 다른 사람과 자꾸 비교하게 돼요."}
            key={loadingPost ? "loading" : "ready"}
            defaultValue={initialBody}
            onChangeText={setBody}
            multiline
            maxLength={MAX}
            autoFocus={!editId}
          />
          <Text style={styles.count}>
            {body.length}/{MAX}
          </Text>
          <View style={styles.photoRow}>
            {photos.map((u) => (
              <View key={u}>
                <Image source={{ uri: u }} style={styles.photo} />
                <TouchableOpacity
                  style={styles.photoRemove}
                  onPress={() => setPhotos((prev) => prev.filter((x) => x !== u))}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close" size={14} color={COLORS.white} />
                </TouchableOpacity>
              </View>
            ))}
            {photos.length < MAX_PHOTOS ? (
              <TouchableOpacity style={styles.photoAdd} onPress={addPhotos} activeOpacity={0.8}>
                <Ionicons
                  name={uploading ? "hourglass-outline" : "image-outline"}
                  size={22}
                  color={COLORS.textSecondary}
                />
                <Text style={styles.photoAddText}>
                  {photos.length}/{MAX_PHOTOS}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <View style={styles.notice}>
            <Text style={styles.noticeText}>
              이름 없이 {"\"익명의 수련자\""}로 올라가요. 다른 사용자와 선생님이 댓글을 달 수 있어요.
            </Text>
            <Text style={styles.noticeText}>
              이름, 연락처, 요가원처럼 나를 알 수 있는 정보는 적지 말아 주세요. 얼굴이 나온 사진도 조심해 주세요.
            </Text>
            <Text style={styles.noticeText}>
              비방이나 거친 말은 신고되면 숨겨지고, 운영 정책에 따라 이용이 제한될 수 있어요.
            </Text>
          </View>
        </ScrollView>
        <View style={styles.submitWrap}>
          <Button title={editId ? "저장" : "올리기"} onPress={save} loading={saving} disabled={!canSave} />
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
  photoRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  photo: { width: 72, height: 72, borderRadius: RADIUS.md, backgroundColor: COLORS.surface },
  photoRemove: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center",
  },
  photoAdd: {
    width: 72,
    height: 72,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  photoAddText: { ...TEXT.micro, color: COLORS.textSecondary },
  noticeText: { ...TEXT.caption, color: COLORS.textSecondary },
  submitWrap: { padding: SPACING.lg },
});
