// 날짜 문자열(YYYY-MM-DD) 유틸. DB 의 date 칸(practice_date, attendance_date, start_date, end_date)은
// 모두 "한국 달력의 그 날"이다. `new Date().toISOString().slice(0, 10)` 은 UTC 날짜라서
// 한국 자정부터 오전 9시 사이에는 어제 날짜가 나온다. 날짜 문자열은 이 파일의 함수로만 만든다.

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** 어떤 시각이 한국에서 며칠인지 */
export function kstDateString(at: Date | string | number = Date.now()): string {
  const ms = at instanceof Date ? at.getTime() : new Date(at).getTime();
  return new Date(ms + KST_OFFSET_MS).toISOString().slice(0, 10);
}

/** 한국의 오늘 */
export function kstToday(): string {
  return kstDateString(Date.now());
}

/** 달력에서 고른 날(Date)을 기기 달력 기준 그대로 문자열로 */
export function pickedDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** 날짜 문자열에 일수를 더한다 (시간대 영향 없음) */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** to - from 일수 (날짜 문자열끼리) */
export function daysBetween(from: string, to: string): number {
  const a = new Date(`${from.slice(0, 10)}T00:00:00Z`).getTime();
  const b = new Date(`${to.slice(0, 10)}T00:00:00Z`).getTime();
  return Math.round((b - a) / DAY_MS);
}
