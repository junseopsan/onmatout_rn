export interface Asana {
  id: string;
  sanskrit_name_kr: string;
  sanskrit_name_en: string;
  sanskrit_name?: string;
  sanskrit_meaning?: string;
  level: string;
  effect: string;
  created_at: string;
  updated_at: string;
  category_key: string;
  image_number: string;
  asana_meaning: string;
}

export type AsanaCategory =
  | "Seated"
  | "Standing"
  | "ForwardBend"
  | "BackBend"
  | "Twist"
  | "Balance"
  | "Armbalance"
  | "Inversion"
  | "Rest";

export type AsanaDifficulty = "beginner" | "intermediate" | "advanced";

export interface AsanaFilter {
  category?: AsanaCategory;
  difficulty?: AsanaDifficulty;
  search?: string;
  favorites?: boolean;
}
