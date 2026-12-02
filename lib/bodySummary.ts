import {
  BODY_CONDITIONS,
  BODY_PARTS,
  parseBodyCheck,
} from "../constants/bodyCheck";
import type { Record as PracticeRecord } from "../types/record";
import { addDays, kstToday } from "./utils/date";

// 최근 수련 기록의 몸 상태를 선생님에게 보낼 글로 정리한다.
// AI 를 쓰지 않고 기록을 그대로 센다. 선생님에게 가는 글에 지어낸 내용이 섞이면 안 되기 때문이다.

export type BodySummary = {
  text: string;
  /** 기간 안의 수련 기록 수 */
  recordCount: number;
  /** 그중 몸 상태를 적은 기록 수 */
  checkedCount: number;
};

const md = (day: string) => {
  const [, m, d] = day.split("-").map(Number);
  return `${m}월 ${d}일`;
};

const dayOf = (r: PracticeRecord) => String(r.practice_date || r.date || "").slice(0, 10);

export function buildBodySummary(records: PracticeRecord[], days = 14): BodySummary {
  const today = kstToday();
  const from = addDays(today, -(days - 1));
  const inRange = records
    .filter((r) => {
      const d = dayOf(r);
      return d >= from && d <= today;
    })
    .sort((a, b) => dayOf(b).localeCompare(dayOf(a)));

  const conditionCount = new Map<string, number>();
  const partCount = new Map<string, { total: number; pain: number }>();
  let noDiscomfort = 0;
  let checkedCount = 0;

  for (const r of inRange) {
    const b = parseBodyCheck(r.body_check);
    if (!b) continue;
    checkedCount += 1;
    if (b.condition) conditionCount.set(b.condition, (conditionCount.get(b.condition) ?? 0) + 1);
    if (b.level === "none") noDiscomfort += 1;
    if (b.level === "stiff" || b.level === "pain") {
      const parts = b.parts?.length ? b.parts : ["_unknown"];
      for (const p of parts) {
        const cur = partCount.get(p) ?? { total: 0, pain: 0 };
        cur.total += 1;
        if (b.level === "pain") cur.pain += 1;
        partCount.set(p, cur);
      }
    }
  }

  const lines: string[] = [];
  lines.push(`[몸 상태 요약] ${md(from)} ~ ${md(today)}`);
  lines.push(`수련 ${inRange.length}회 (몸 상태 기록 ${checkedCount}회)`);

  const cond = BODY_CONDITIONS.filter((c) => conditionCount.has(c.key))
    .map((c) => `${c.label.replace(/(워요|이에요)$/, (m) => (m === "워요" ? "움" : ""))} ${conditionCount.get(c.key)}회`)
    .join(", ");
  if (cond) lines.push(`컨디션: ${cond}`);

  const parts = Array.from(partCount.entries())
    .sort((a, b) => b[1].pain - a[1].pain || b[1].total - a[1].total)
    .map(([key, v]) => {
      const name = key === "_unknown" ? "부위 미기재" : BODY_PARTS.find((p) => p.key === key)?.label ?? key;
      return v.pain > 0 ? `${name} ${v.total}회(아픔 ${v.pain}회)` : `${name} ${v.total}회`;
    })
    .join(", ");
  if (parts) lines.push(`불편했던 곳: ${parts}`);
  else if (noDiscomfort > 0) lines.push("불편했던 곳: 없음");

  const memos = inRange
    .filter((r) => (r.memo ?? "").trim().length > 0)
    .slice(0, 3)
    .map((r) => {
      const m = r.memo.trim().replace(/\s+/g, " ");
      return `- ${md(dayOf(r))}: ${m.length > 80 ? `${m.slice(0, 80)}…` : m}`;
    });
  if (memos.length > 0) {
    lines.push("최근 메모");
    lines.push(...memos);
  }

  return { text: lines.join("\n"), recordCount: inRange.length, checkedCount };
}
