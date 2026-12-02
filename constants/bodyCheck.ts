// 수련 기록의 몸 상태 체크 항목. DB(practice_records.body_check)에는 key 만 저장한다.

export type BodyCondition = "light" | "normal" | "heavy";
export type BodyLevel = "none" | "stiff" | "pain";

export interface BodyCheck {
  /** 오늘 몸의 전반적인 느낌 */
  condition?: BodyCondition;
  /** 불편한 정도 */
  level?: BodyLevel;
  /** 불편한 부위 */
  parts?: string[];
}

export const BODY_CONDITIONS: { key: BodyCondition; label: string }[] = [
  { key: "light", label: "가벼워요" },
  { key: "normal", label: "보통이에요" },
  { key: "heavy", label: "무거워요" },
];

export const BODY_LEVELS: { key: BodyLevel; label: string }[] = [
  { key: "none", label: "불편한 곳 없음" },
  { key: "stiff", label: "뻐근해요" },
  { key: "pain", label: "아파요" },
];

export const BODY_PARTS: { key: string; label: string }[] = [
  { key: "neck", label: "목" },
  { key: "shoulder", label: "어깨" },
  { key: "upper_back", label: "등" },
  { key: "lower_back", label: "허리" },
  { key: "pelvis", label: "골반" },
  { key: "hip", label: "고관절" },
  { key: "hamstring", label: "햄스트링" },
  { key: "knee", label: "무릎" },
  { key: "ankle", label: "발목" },
  { key: "wrist", label: "손목" },
];

const label = <T extends { key: string; label: string }>(list: T[], key?: string) =>
  list.find((x) => x.key === key)?.label ?? null;

/** 아무것도 고르지 않았으면 null 로 저장한다 */
export function normalizeBodyCheck(b: BodyCheck | null | undefined): BodyCheck | null {
  if (!b) return null;
  const level = b.level;
  // 불편한 곳이 없다고 했으면 부위는 남기지 않는다
  const parts = level && level !== "none" ? (b.parts ?? []).filter(Boolean) : [];
  if (!b.condition && !level) return null;
  return { ...(b.condition ? { condition: b.condition } : {}), ...(level ? { level } : {}), ...(parts.length ? { parts } : {}) };
}

/** DB 에서 읽은 값(문자열일 수도 있음)을 안전하게 BodyCheck 로 */
export function parseBodyCheck(raw: unknown): BodyCheck | null {
  try {
    const v = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!v || typeof v !== "object") return null;
    const o = v as Record<string, unknown>;
    return normalizeBodyCheck({
      condition: BODY_CONDITIONS.some((c) => c.key === o.condition) ? (o.condition as BodyCondition) : undefined,
      level: BODY_LEVELS.some((c) => c.key === o.level) ? (o.level as BodyLevel) : undefined,
      parts: Array.isArray(o.parts) ? o.parts.filter((p): p is string => typeof p === "string") : [],
    });
  } catch {
    return null;
  }
}

/** 화면에 보여 줄 한 줄 요약. 예: ["몸이 무거워요", "어깨, 허리가 뻐근해요"] */
export function bodyCheckLines(b: BodyCheck | null | undefined): string[] {
  if (!b) return [];
  const lines: string[] = [];
  const cond = label(BODY_CONDITIONS, b.condition);
  if (cond) lines.push(`몸이 ${cond}`);
  if (b.level === "none") lines.push("불편한 곳 없음");
  else if (b.level) {
    const parts = (b.parts ?? []).map((p) => label(BODY_PARTS, p)).filter(Boolean).join(", ");
    const lv = label(BODY_LEVELS, b.level);
    lines.push(parts ? `${parts} ${lv}` : `${lv}`);
  }
  return lines;
}
