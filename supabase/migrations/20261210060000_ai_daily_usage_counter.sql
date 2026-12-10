-- 지난 상담을 지워도 오늘 쓴 횟수가 줄지 않게, 횟수는 따로 센다.
create table if not exists public.ai_usage_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  used int not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage_days enable row level security;

create or replace function public.ai_usage_bump()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if NEW.user_id is null then return new; end if;
  insert into ai_usage_days (user_id, day, used)
  values (NEW.user_id, (now() at time zone 'Asia/Seoul')::date, 1)
  on conflict (user_id, day) do update set used = ai_usage_days.used + 1;
  return new;
exception when others then
  return new;
end $$;

drop trigger if exists ai_answer_logs_usage on public.ai_answer_logs;
create trigger ai_answer_logs_usage after insert on public.ai_answer_logs
  for each row execute function public.ai_usage_bump();

insert into ai_usage_days (user_id, day, used)
select user_id, (now() at time zone 'Asia/Seoul')::date, count(*)::int
  from ai_answer_logs
 where user_id is not null
   and created_at >= (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul')
 group by user_id
on conflict (user_id, day) do update set used = excluded.used;

create or replace function public.ai_daily_usage(p_user_id uuid default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'used', coalesce((
      select used from ai_usage_days
       where user_id = coalesce(auth.uid(), p_user_id)
         and day = (now() at time zone 'Asia/Seoul')::date
    ), 0),
    'limit', ai_daily_limit()
  );
$$;

revoke all on function public.ai_usage_bump() from public, anon, authenticated;
