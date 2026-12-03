-- 하루 한 장 카드 모으기
-- 수련 기록에 "그날의 카드"(아사나 한 장)를 붙인다. 서로 다른 카드 100장을 모으는 것이 목표.
--  - 카드는 날짜당 한 장 (사용자, 날짜 기준 유니크)
--  - 새 기록은 오늘과 어제 날짜에만 카드를 붙일 수 있고, 글이 20자 이상이어야 한다
--  - 이 기능 전에 써 둔 기록은 그 기록에 담긴 아사나 중 하나를 본인이 골라 카드로 삼을 수 있다

alter table public.practice_records
  add column if not exists card_asana_id uuid references public.asanas(id) on delete set null;

create unique index if not exists practice_records_card_per_day
  on public.practice_records (user_id, practice_date) where card_asana_id is not null;
create index if not exists practice_records_card_idx
  on public.practice_records (user_id, card_asana_id) where card_asana_id is not null;

create or replace function public.enforce_record_card()
returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare
  -- 이 시각 전에 만든 기록은 "예전 기록"으로 본다
  v_launch constant timestamptz := '2026-12-03T05:00:00Z';
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_legacy boolean;
begin
  if new.card_asana_id is null or auth.uid() is null then return new; end if;
  if tg_op = 'UPDATE'
     and new.card_asana_id is not distinct from old.card_asana_id
     and new.practice_date is not distinct from old.practice_date then
    return new;
  end if;

  v_legacy := tg_op = 'UPDATE' and old.created_at < v_launch;
  if v_legacy then
    if new.practice_date is distinct from old.practice_date then
      raise exception 'CARD_DATE_LOCKED';
    end if;
    if not (coalesce(new.asanas, '[]'::jsonb) ? new.card_asana_id::text) then
      raise exception 'CARD_NOT_IN_RECORD';
    end if;
    return new;
  end if;

  if new.practice_date > v_today or new.practice_date < v_today - 1 then
    raise exception 'CARD_DATE_WINDOW';
  end if;
  if char_length(btrim(coalesce(new.memo, ''))) < 20 then
    raise exception 'CARD_MEMO_TOO_SHORT';
  end if;
  return new;
end $$;

drop trigger if exists trg_enforce_record_card on public.practice_records;
create trigger trg_enforce_record_card before insert or update on public.practice_records
  for each row execute function public.enforce_record_card();

-- 예전 기록 중 아사나가 하나뿐인 것은 고를 것이 없으므로 바로 그날의 카드로 삼는다.
-- (같은 날 기록이 여럿이면 먼저 쓴 것 하나만)
update public.practice_records p
   set card_asana_id = (p.asanas->>0)::uuid
  from (
    select id, row_number() over (partition by user_id, practice_date order by created_at) rn
      from public.practice_records
     where card_asana_id is null
       and jsonb_typeof(asanas) = 'array' and jsonb_array_length(asanas) = 1
       and (asanas->>0) ~ '^[0-9a-f-]{36}$'
  ) x
 where x.id = p.id and x.rn = 1
   and exists (select 1 from public.asanas a where a.id::text = p.asanas->>0)
   and not exists (
     select 1 from public.practice_records q
      where q.user_id = p.user_id and q.practice_date = p.practice_date and q.card_asana_id is not null
   );
