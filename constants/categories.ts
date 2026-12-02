import { AsanaCategory } from "../types/asana";

export const CATEGORIES: Record<
  AsanaCategory,
  { label: string; emoji: string; color: string }
> = {
  Rest: {
    label: "휴식",
    emoji: "😌",
    color: "#8A8F98",
  },
  ForwardBend: {
    label: "전굴",
    emoji: "🙇",
    color: "#7E9A5B",
  },
  BackBend: {
    label: "후굴",
    emoji: "🏹",
    color: "#BF6B5F",
  },
  Twist: {
    label: "비틀기",
    emoji: "🔄",
    color: "#B88A3E",
  },
  Standing: {
    label: "스탠딩",
    emoji: "🧍",
    color: "#5F7FA8",
  },
  Inversion: {
    label: "도립",
    emoji: "🤸",
    color: "#B0708F",
  },
  Core: {
    label: "코어",
    emoji: "💪",
    color: "#5B9A86",
  },
  SideBend: {
    label: "측굴",
    emoji: "↔️",
    color: "#8576B0",
  },
  Basic: {
    label: "기본",
    emoji: "⭐",
    color: "#5E97A3",
  },
  Armbalance: {
    label: "암밸런스",
    emoji: "🤸‍♂️",
    color: "#C28457",
  },
};

// 카테고리 표시 순서 (아사나 탭, 검색 모달 등에서 공통 사용)
export const CATEGORY_ORDER: AsanaCategory[] = [
  "Basic",
  "BackBend",
  "ForwardBend",
  "Twist",
  "Inversion",
  "SideBend",
  "Standing",
  "Armbalance",
  "Core",
  "Rest",
];

export const CATEGORY_OPTIONS = CATEGORY_ORDER.map((key) => ({
  value: key,
  ...CATEGORIES[key],
}));
