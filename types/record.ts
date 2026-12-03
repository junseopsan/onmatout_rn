import type { BodyCheck } from "../constants/bodyCheck";

export interface Record {
  id: string;
  user_id: string;
  date: string; // YYYY-MM-DD 형식
  practice_date?: string; // YYYY-MM-DD 형식 (새 스키마)
  practice_time?: string; // 수련 시간 (새 스키마)
  title: string; // 기록 제목
  asanas: string[]; // 선택된 아사나 ID 배열
  memo: string; // 경험 메모 (최대 500자)
  states?: string[]; // (구) 선택된 상태 배열 — 입력 UI 제거됨, 호환용
  photos: string[]; // 사진 URL 배열 (최대 3장)
  created_at: string;
  updated_at: string;
  body_check?: BodyCheck | null; // (예전) 몸 상태 체크. 입력 화면은 없앴고 저장된 값만 남아 있다
  ai_comment?: string | null; // AI 한마디
  card_asana_id?: string | null; // 이 기록의 카드 (하루 한 장 모으는 아사나)
  // 목록 조회 때 채워지는 카드 아사나 정보
  card_asana?: {
    id: string;
    image_number?: string;
    category_name_en?: string;
    sanskrit_name_kr?: string;
    sanskrit_name_en?: string;
  } | null;
  attendance_id?: string | null; // 요가원 출석으로 자동 생긴 기록이면 출석 id
}

export interface RecordFormData {
  title: string; // 기록 제목
  asanas: string[];
  memo: string;
  states?: string[];
  photos: string[];
  body_check?: BodyCheck | null;
  /** 이 기록의 카드. undefined 면 건드리지 않는다 */
  card_asana_id?: string | null;
  date?: string; // 선택적 날짜 필드 (기본값: 오늘)
}

export interface State {
  id: string;
  label: string;
  emoji: string;
  color: string;
}

export interface RecordFilter {
  start_date?: string;
  end_date?: string;
  asana_id?: string;
  states?: string[];
}
