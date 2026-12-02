-- 수련 기록에 코치 한마디 (AI 가 기록을 보고 남기는 짧은 코멘트)
alter table public.practice_records add column if not exists ai_comment text;
alter table public.practice_records add column if not exists ai_comment_at timestamptz;
