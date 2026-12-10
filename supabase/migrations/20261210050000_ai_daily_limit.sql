-- AI 상담 하루 횟수 제한.
-- 하루는 한국 시간 자정 기준. 한도는 app_config 의 ai_daily_limit (없으면 10).
create or replace function public.ai_daily_limit()
returns int language sql stable security definer set search_path = public as $$
  select coalesce(
    (select nullif(value, '')::int from app_config where key = 'ai_daily_limit'),
    10
  );
$$;

-- 오늘 쓴 횟수와 한도. p_user_id 는 서버(서비스 키)에서만 쓴다. 앱에서는 늘 자기 것만 본다.
create or replace function public.ai_daily_usage(p_user_id uuid default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'used', (
      select count(*)::int from ai_answer_logs
       where user_id = coalesce(auth.uid(), p_user_id)
         and created_at >= (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul')
    ),
    'limit', ai_daily_limit()
  );
$$;

revoke all on function public.ai_daily_limit() from public, anon;
revoke all on function public.ai_daily_usage(uuid) from public, anon;
grant execute on function public.ai_daily_usage(uuid) to authenticated, service_role;
grant execute on function public.ai_daily_limit() to service_role;
