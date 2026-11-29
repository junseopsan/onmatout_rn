-- 아사나별 내 수련 기록.
-- 한 아사나를 수련할 때마다 한 줄씩 쌓는다 (유지 시간, 느낌, 메모, 사진).
-- 이후 AI 코치(체크인 대화, 주간 피드백)가 읽는 기본 데이터가 된다.
--
-- 계정 삭제: user_id 가 auth.users 를 CASCADE 로 참조하므로
-- delete_my_account() 의 auth.users 삭제 시 함께 지워진다.

create table if not exists public.asana_practice_logs (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  asana_id      uuid not null references public.asanas(id) on delete cascade,
  practiced_on  date not null default ((now() at time zone 'Asia/Seoul')::date),
  hold_seconds  integer check (hold_seconds is null or hold_seconds between 0 and 36000),
  feeling       smallint check (feeling is null or feeling between 1 and 5),
  note          text check (note is null or char_length(note) <= 2000),
  photo_url     text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists asana_practice_logs_user_asana_idx
  on public.asana_practice_logs (user_id, asana_id, practiced_on desc, created_at desc);

create index if not exists asana_practice_logs_user_date_idx
  on public.asana_practice_logs (user_id, practiced_on desc);

-- updated_at 자동 갱신 (기존 공용 트리거 함수 재사용)
drop trigger if exists trg_asana_practice_logs_updated_at on public.asana_practice_logs;
create trigger trg_asana_practice_logs_updated_at
  before update on public.asana_practice_logs
  for each row execute function public.set_updated_at();

-- RLS: 본인 기록만
alter table public.asana_practice_logs enable row level security;

drop policy if exists asana_practice_logs_select_own on public.asana_practice_logs;
create policy asana_practice_logs_select_own on public.asana_practice_logs
  for select to authenticated using (user_id = auth.uid());

drop policy if exists asana_practice_logs_insert_own on public.asana_practice_logs;
create policy asana_practice_logs_insert_own on public.asana_practice_logs
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists asana_practice_logs_update_own on public.asana_practice_logs;
create policy asana_practice_logs_update_own on public.asana_practice_logs
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists asana_practice_logs_delete_own on public.asana_practice_logs;
create policy asana_practice_logs_delete_own on public.asana_practice_logs
  for delete to authenticated using (user_id = auth.uid());
