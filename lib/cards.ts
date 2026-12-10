import type { Record as PracticeRecord } from "../types/record";
import { addDays, kstToday } from "./utils/date";

// 하루 한 장 카드 모으기: 하루에 한 장씩 써서 100장을 채운다. 같은 아사나로 여러 번 써도 쓸 때마다 한 장이다.

/** 모아야 하는 카드 수 */
export const CARD_GOAL = 100;
/** 카드를 붙이려면 글이 이만큼은 있어야 한다 (서버 규칙과 같은 값) */
export const CARD_MEMO_MIN = 20;
/** 진행 막대에 표시하는 중간 지점 */
export const CARD_MILESTONES = [7, 30, 50, CARD_GOAL];

export type CollectedCard = {
  /** 카드 한 장의 고유 키 (그 글의 id) */
  key: string;
  asanaId: string;
  asana: NonNullable<PracticeRecord["card_asana"]>;
  /** 이 카드의 글 */
  record: PracticeRecord;
  /** 모은 날 */
  date: string;
};

const dayOf = (r: PracticeRecord) => String(r.practice_date || r.date || "").slice(0, 10);

/** 기록에서 모은 카드를 뽑는다. 글 한 편이 카드 한 장이다 (같은 아사나로 또 쓰면 한 장 더). 최근에 쓴 순서. */
export function collectCards(records: PracticeRecord[]): CollectedCard[] {
  return records
    .filter((r) => r.card_asana_id && r.card_asana)
    .map((r) => ({
      key: r.id,
      asanaId: r.card_asana_id as string,
      asana: r.card_asana as NonNullable<PracticeRecord["card_asana"]>,
      record: r,
      date: dayOf(r),
    }))
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        String(b.record.created_at ?? "").localeCompare(String(a.record.created_at ?? "")),
    );
}

/** 오늘과 어제 중 아직 카드를 쓰지 않은 날 (오늘이 먼저) */
export function openCardDates(records: PracticeRecord[]): string[] {
  const today = kstToday();
  const used = new Set(records.filter((r) => r.card_asana_id).map(dayOf));
  return [today, addDays(today, -1)].filter((d) => !used.has(d));
}

/** 그 날짜에 이미 카드를 붙인 기록 */
export function cardRecordOn(records: PracticeRecord[], day: string): PracticeRecord | null {
  return records.find((r) => r.card_asana_id && dayOf(r) === day) ?? null;
}

/** 서버가 돌려준 카드 규칙 오류를 사용자에게 보여 줄 말로 */
export function cardErrorMessage(message: string | undefined | null): string | null {
  const m = message ?? "";
  if (m.includes("CARD_MEMO_TOO_SHORT")) return `카드를 모으려면 글을 ${CARD_MEMO_MIN}자 이상 써 주세요.`;
  if (m.includes("CARD_DATE_WINDOW")) return "카드는 오늘과 어제 날짜에만 모을 수 있어요.";
  if (m.includes("CARD_NOT_IN_RECORD")) return "이 기록에 담긴 아사나 중에서 골라 주세요.";
  if (m.includes("CARD_DATE_LOCKED")) return "예전 기록은 날짜를 바꿀 수 없어요.";
  if (m.includes("practice_records_card_per_day")) return "그 날짜에는 이미 카드를 모았어요.";
  return null;
}
