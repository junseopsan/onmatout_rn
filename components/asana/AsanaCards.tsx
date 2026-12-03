import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import React, { useState } from "react";
import { Dimensions, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { COLORS } from "../../constants/Colors";
import { SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { supabase } from "../../lib/supabase";

interface Props {
  asanaId: string;
  /** 밝은 화면 위에 놓일 때 */
  light?: boolean;
}

// 카드 이미지 비율 (1080 x 1350)
const RATIO = 1350 / 1080;
const GAP = 10;

// 아사나 카드(앞면, 뒷면). 인스타그램에 게시된 카드가 있는 아사나에만 나타난다.
// 누르면 크게 본다.
export function AsanaCards({ asanaId, light = false }: Props) {
  const [zoom, setZoom] = useState<string | null>(null);
  const { data: urls } = useQuery({
    queryKey: ["asanaCardImages", asanaId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_asana_card_images", { p_asana_id: asanaId });
      if (error) throw error;
      return ((data as string[] | null) ?? []).filter(Boolean).slice(0, 2);
    },
    staleTime: 10 * 60 * 1000,
  });

  if (!urls || urls.length === 0) return null;

  const screenW = Dimensions.get("window").width;
  const cardW = (screenW - SPACING.xl * 2 - GAP * (urls.length - 1)) / Math.max(urls.length, 2);

  return (
    <View style={styles.wrap}>
      <Text style={[styles.title, light && { color: "#6B6B6B" }]}>아사나 카드</Text>
      <View style={styles.row}>
        {urls.map((u) => (
          <Pressable key={u} onPress={() => setZoom(u)} style={({ pressed }) => pressed && { opacity: 0.85 }}>
            <Image
              source={{ uri: u }}
              style={{ width: cardW, height: cardW * RATIO, borderRadius: 10 }}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={150}
            />
          </Pressable>
        ))}
      </View>

      <Modal visible={!!zoom} transparent animationType="fade" onRequestClose={() => setZoom(null)}>
        <Pressable style={styles.backdrop} onPress={() => setZoom(null)}>
          {zoom ? (
            <Image
              source={{ uri: zoom }}
              style={{ width: screenW, height: screenW * RATIO }}
              contentFit="contain"
              cachePolicy="memory-disk"
            />
          ) : null}
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: SPACING.xxl },
  title: { color: COLORS.textSecondary, fontSize: 14, fontFamily: FONT.sans, marginBottom: SPACING.sm },
  row: { flexDirection: "row", gap: GAP },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.92)", alignItems: "center", justifyContent: "center" },
});
