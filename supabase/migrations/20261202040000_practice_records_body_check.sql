-- 수련 기록의 몸 상태 체크 (선택 입력).
-- 예: {"condition": "heavy", "level": "stiff", "parts": ["shoulder", "lower_back"]}
alter table public.practice_records add column if not exists body_check jsonb;
