import React, { useEffect, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { COLORS } from "../../constants/Colors";
import { LegalMarkdown } from "../../components/LegalMarkdown";
import { legalAPI } from "../../lib/api/legal";
import { FONT } from "../../constants/Typography";
import { LoadingDots } from "../../components/ui/LoadingDots";

// 개인정보처리방침 — legal_documents(doc_key=privacy_policy)에서 조회.
// 소스 하드코딩을 제거하고 서버 최신 문구를 렌더한다(BO에서 편집).
export default function PrivacyPolicyScreen() {
  const [body, setBody] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    legalAPI.getDoc("privacy_policy").then((d) => {
      if (!alive) return;
      setBody(d?.body ?? null);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <View style={styles.container}>
      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {loading ? (
          <LoadingDots style={styles.loading} />
        ) : body ? (
          <LegalMarkdown body={body} />
        ) : (
          <Text style={styles.fallback}>
            문서를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 100,
  },
  loading: {
    marginTop: 48,
  },
  fallback: {
    fontSize: 16,
    fontFamily: FONT.sansRegular,
    color: COLORS.textSecondary,
    marginTop: 48,
    textAlign: "center",
  },
});
