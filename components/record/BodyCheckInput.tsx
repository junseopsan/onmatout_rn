import React from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  BODY_CONDITIONS,
  BODY_LEVELS,
  BODY_PARTS,
  type BodyCheck,
} from "../../constants/bodyCheck";
import { COLORS } from "../../constants/Colors";
import { SPACING } from "../../constants/Design";
import { FONT } from "../../constants/Typography";
import { haptics } from "../../lib/haptics";
import { Chip } from "../ui/Chip";

interface Props {
  value: BodyCheck;
  onChange: (next: BodyCheck) => void;
}

// 수련 기록의 몸 상태 체크 (선택). 고른 것을 한 번 더 누르면 해제된다.
export function BodyCheckInput({ value, onChange }: Props) {
  const parts = value.parts ?? [];
  const showParts = value.level === "stiff" || value.level === "pain";

  const togglePart = (key: string) => {
    haptics.select();
    onChange({ ...value, parts: parts.includes(key) ? parts.filter((p) => p !== key) : [...parts, key] });
  };

  return (
    <View>
      <Text style={styles.q}>오늘 몸은 어땠나요?</Text>
      <View style={styles.row}>
        {BODY_CONDITIONS.map((c) => (
          <Chip
            key={c.key}
            label={c.label}
            active={value.condition === c.key}
            onPress={() => {
              haptics.select();
              onChange({ ...value, condition: value.condition === c.key ? undefined : c.key });
            }}
          />
        ))}
      </View>

      <Text style={[styles.q, styles.qGap]}>불편한 곳이 있었나요?</Text>
      <View style={styles.row}>
        {BODY_LEVELS.map((c) => (
          <Chip
            key={c.key}
            label={c.label}
            active={value.level === c.key}
            color={c.key === "pain" ? COLORS.error : undefined}
            onPress={() => {
              haptics.select();
              onChange({ ...value, level: value.level === c.key ? undefined : c.key });
            }}
          />
        ))}
      </View>

      {showParts ? (
        <>
          <Text style={[styles.q, styles.qGap]}>어디가 그랬나요? (여러 곳 선택)</Text>
          <View style={styles.row}>
            {BODY_PARTS.map((p) => (
              <Chip
                key={p.key}
                label={p.label}
                size="sm"
                active={parts.includes(p.key)}
                onPress={() => togglePart(p.key)}
              />
            ))}
          </View>
        </>
      ) : null}

      {value.level === "pain" ? (
        <Text style={styles.note}>
          통증이 계속되면 무리하지 말고 선생님이나 전문가와 상의해 주세요.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  q: { color: COLORS.textSecondary, fontSize: 13, fontFamily: FONT.sans, marginBottom: SPACING.sm },
  qGap: { marginTop: SPACING.lg },
  row: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  note: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontFamily: FONT.sansRegular,
    lineHeight: 17,
    marginTop: SPACING.md,
  },
});
