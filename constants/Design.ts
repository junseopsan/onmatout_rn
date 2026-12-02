// 디자인 토큰: 모서리 반경과 간격. 색은 Colors.ts, 글꼴은 Typography.ts.

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 22,
  fab: 28,
  card: 24,
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  // 화면 좌우 여백 (모든 화면 공통)
  gutter: 20,
} as const;
