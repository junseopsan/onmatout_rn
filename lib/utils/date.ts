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

// 화면에 보여 주는 짧은 날짜 (한국 시간). 올해면 "6월 23일", 다른 해면 "2025. 6. 23."
export function shortDate(at: string | Date): string {
  const day = kstDateString(at);
  if (!day) return "";
  const [y, m, d] = day.split("-").map(Number);
  if (String(y) === kstToday().slice(0, 4)) return `${m}월 ${d}일`;
  return `${y}. ${m}. ${d}.`;
}

// "방금", "5분 전", "3시간 전", "2일 전", 그보다 오래되면 짧은 날짜
export function timeAgo(at: string | Date): string {
  const diff = Date.now() - new Date(at).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "방금";
  if (min < 60) return `${min}분 전`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}시간 전`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}일 전`;
  return shortDate(at);
}
