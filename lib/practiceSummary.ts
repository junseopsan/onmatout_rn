import type { Record as PracticeRecord } from "../types/record";
import { addDays, kstToday } from "./utils/date";

// 최근 수련을 선생님에게 보낼 글로 정리한다.
// AI 를 쓰지 않고 기록을 그대로 센다. 선생님에게 가는 글에 지어낸 내용이 섞이면 안 되기 때문이다.

export type PracticeSummary = {
  text: string;
  /** 기간 안의 수련 기록 수 */
  recordCount: number;
};

const md = (day: string) => {
  const [, m, d] = day.split("-").map(Number);
  return `${m}월 ${d}일`;
};

const dayOf = (r: PracticeRecord) => String(r.practice_date || r.date || "").slice(0, 10);

export function buildPracticeSummary(records: PracticeRecord[], days = 14): PracticeSummary {
  const today = kstToday();
  const from = addDays(today, -(days - 1));
  const inRange = records
    .filter((r) => {
      const d = dayOf(r);
      return d >= from && d <= today;
    })
    .sort((a, b) => dayOf(b).localeCompare(dayOf(a)));

  const lines: string[] = [];
  lines.push(`[수련 요약] ${md(from)} ~ ${md(today)}`);
  lines.push(`수련 ${inRange.length}회`);

  // 이 기간에 카드로 쓴 아사나 (중복 없이, 최근 순)
  const cardNames: string[] = [];
  for (const r of inRange) {
    const name = r.card_asana?.sanskrit_name_kr;
    if (name && !cardNames.includes(name)) cardNames.push(name);
  }
  if (cardNames.length > 0) lines.push(`수련한 아사나: ${cardNames.join(", ")}`);

  const memos = inRange
    .filter((r) => (r.memo ?? "").trim().length > 0)
    .slice(0, 4)
    .map((r) => {
      const m = r.memo.trim().replace(/\s+/g, " ");
      const who = r.card_asana?.sanskrit_name_kr ? ` (${r.card_asana.sanskrit_name_kr})` : "";
      return `- ${md(dayOf(r))}${who}: ${m.length > 90 ? `${m.slice(0, 90)}…` : m}`;
    });
  if (memos.length > 0) {
    lines.push("최근에 쓴 글");
    lines.push(...memos);
  }

  return { text: lines.join("\n"), recordCount: inRange.length };
}
