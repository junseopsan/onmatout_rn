import { AsanaCategory } from "../types/asana";

// 아사나 분류 9가지. 아사나 카드에서 정리한 분류와 같다 (DB asanas.category_key).
export const CATEGORIES: Record<
  AsanaCategory,
  { label: string; emoji: string; color: string }
> = {
  Seated: { label: "좌법", emoji: "🧘", color: "#5E97A3" },
  Standing: { label: "스탠딩", emoji: "🧍", color: "#5F7FA8" },
  ForwardBend: { label: "전굴", emoji: "🙇", color: "#7E9A5B" },
  BackBend: { label: "후굴", emoji: "🏹", color: "#BF6B5F" },
  Twist: { label: "비틀기", emoji: "🔄", color: "#B88A3E" },
  Balance: { label: "밸런스", emoji: "⚖️", color: "#5B9A86" },
  Armbalance: { label: "암밸런스", emoji: "🤸‍♂️", color: "#C28457" },
  Inversion: { label: "역자세", emoji: "🤸", color: "#B0708F" },
  Rest: { label: "휴식", emoji: "😌", color: "#8A8F98" },
};

// 분류 표시 순서 (아사나 탭, 검색 모달 등에서 공통 사용). 카드 번호 순서와 같다.
export const CATEGORY_ORDER: AsanaCategory[] = [
  "Seated",
  "Standing",
  "ForwardBend",
  "BackBend",
  "Twist",
  "Balance",
  "Armbalance",
  "Inversion",
  "Rest",
];

export const CATEGORY_OPTIONS = CATEGORY_ORDER.map((key) => ({
  value: key,
  ...CATEGORIES[key],
}));
