-- 수련자 둘러보기와 수련자끼리의 1:1 대화.
-- 둘러보기는 스스로 켠 사람만 목록에 보이고, 켠 사람만 목록을 볼 수 있다.
-- 대화는 요청하고 상대가 받아야 열린다. 받기 전에는 요청한 사람이 한마디만 보낼 수 있다.

alter table public.user_profiles
  add column if not exists browse_visible boolean not null default false;

create or replace function public.set_browse_visible(p_on boolean)
returns void language sql security definer set search_path = public as $$
  update user_profiles set browse_visible = coalesce(p_on, false), updated_at = now()
   where user_id = auth.uid();
$$;

-- 둘 중 하나라도 상대를 차단했는가
create or replace function public.is_blocked_pair(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from user_blocks
     where (blocker_id = p_a and blocked_id = p_b) or (blocker_id = p_b and blocked_id = p_a)
  );
$$;

create table if not exists public.dm_threads (
  id uuid primary key default gen_random_uuid(),
  user_lo uuid not null references auth.users(id) on delete cascade,
  user_hi uuid not null references auth.users(id) on delete cascade,
  requested_by uuid not null,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  lo_read_at timestamptz,
  hi_read_at timestamptz,
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_lo, user_hi),
  check (user_lo < user_hi)
);

create table if not exists public.dm_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.dm_threads(id) on delete cascade,
  sender_id uuid not null,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists dm_messages_thread_idx on public.dm_messages (thread_id, created_at desc);
create index if not exists dm_threads_hi_idx on public.dm_threads (user_hi);

alter table public.dm_threads enable row level security;
alter table public.dm_messages enable row level security;

-- 읽기는 대화의 두 사람만. 쓰기는 모두 아래 함수로만 한다.
drop policy if exists dm_threads_read on public.dm_threads;
create policy dm_threads_read on public.dm_threads for select to authenticated
  using (auth.uid() in (user_lo, user_hi));
drop policy if exists dm_messages_read on public.dm_messages;
create policy dm_messages_read on public.dm_messages for select to authenticated
  using (exists (
    select 1 from public.dm_threads t
     where t.id = thread_id and auth.uid() in (t.user_lo, t.user_hi)
  ));

do $$ begin
  alter publication supabase_realtime add table public.dm_messages;
exception when others then null; end $$;

-- 둘러보기 목록: 켠 사람만, 차단한 사이는 빼고, 최근에 수련을 남긴 사람부터
create or replace function public.practitioners_browse(p_search text default null, p_offset int default 0)
returns table (user_id uuid, name text, avatar_url text, bio text, card_count int)
language sql stable security definer set search_path = public as $$
  select up.user_id, up.name::text, up.avatar_url, up.bio,
         (select count(*)::int from practice_records pr
           where pr.user_id = up.user_id and pr.card_asana_id is not null) as card_count
    from user_profiles up
   where up.browse_visible
     and up.user_id <> auth.uid()
     and coalesce(btrim(up.name), '') <> ''
     and exists (select 1 from user_profiles me where me.user_id = auth.uid() and me.browse_visible)
     and not is_blocked_pair(auth.uid(), up.user_id)
     and (coalesce(btrim(p_search), '') = '' or up.name ilike '%' || btrim(p_search) || '%')
   order by (select max(pr.created_at) from practice_records pr where pr.user_id = up.user_id) desc nulls last,
            up.created_at desc
   limit 30 offset greatest(coalesce(p_offset, 0), 0);
$$;

-- 수련자 프로필: 이름, 사진, 소개, 모은 카드(아사나와 날짜만. 글과 사진은 주지 않는다), 나와의 대화 상태.
-- 둘러보기를 켠 사람이거나 이미 나와 대화가 있는 사람만 볼 수 있다.
create or replace function public.practitioner_profile(p_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_up user_profiles%rowtype;
  v_thread dm_threads%rowtype;
begin
  if v_me is null then raise exception 'not authenticated'; end if;
  select * into v_up from user_profiles where user_id = p_user_id;
  if not found then return null; end if;
  select * into v_thread from dm_threads
   where user_lo = least(v_me, p_user_id) and user_hi = greatest(v_me, p_user_id);
  if p_user_id <> v_me and is_blocked_pair(v_me, p_user_id) then return null; end if;
  if p_user_id <> v_me and not v_up.browse_visible and v_thread.id is null then return null; end if;
  return jsonb_build_object(
    'user_id', v_up.user_id,
    'name', v_up.name,
    'avatar_url', v_up.avatar_url,
    'bio', v_up.bio,
    'browse_visible', v_up.browse_visible,
    'cards', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', pr.id,
               'date', coalesce(pr.practice_date::text, pr.created_at::date::text),
               'asana', jsonb_build_object(
                 'id', a.id, 'sanskrit_name_kr', a.sanskrit_name_kr,
                 'image_number', a.image_number, 'category_key', a.category_key))
             order by pr.practice_date desc nulls last, pr.created_at desc)
        from practice_records pr join asanas a on a.id = pr.card_asana_id
       where pr.user_id = p_user_id and pr.card_asana_id is not null), '[]'::jsonb),
    'thread', case when v_thread.id is null then null else jsonb_build_object(
      'id', v_thread.id, 'status', v_thread.status, 'requested_by', v_thread.requested_by) end
  );
end $$;

-- 대화 열기: 있으면 그 대화, 없으면 요청 상태로 만든다
create or replace function public.dm_open(p_user_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_id uuid;
begin
  if v_me is null then raise exception 'not authenticated'; end if;
  if p_user_id is null or p_user_id = v_me then raise exception 'invalid target'; end if;
  select id into v_id from dm_threads
   where user_lo = least(v_me, p_user_id) and user_hi = greatest(v_me, p_user_id);
  if v_id is not null then return v_id; end if;
  if is_blocked_pair(v_me, p_user_id) then raise exception 'blocked'; end if;
  if not exists (select 1 from user_profiles where user_id = p_user_id and browse_visible) then
    raise exception 'not available';
  end if;
  insert into dm_threads (user_lo, user_hi, requested_by)
  values (least(v_me, p_user_id), greatest(v_me, p_user_id), v_me)
  on conflict (user_lo, user_hi) do update set last_activity_at = dm_threads.last_activity_at
  returning id into v_id;
  return v_id;
end $$;

-- 메시지 보내기. 요청을 받은 쪽이 답하면 대화가 열린다.
create or replace function public.dm_send(p_thread_id uuid, p_body text)
returns public.dm_messages language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_t dm_threads%rowtype;
  v_peer uuid;
  v_msg dm_messages%rowtype;
begin
  if v_me is null then raise exception 'not authenticated'; end if;
  select * into v_t from dm_threads where id = p_thread_id for update;
  if not found or v_me not in (v_t.user_lo, v_t.user_hi) then raise exception 'not found'; end if;
  v_peer := case when v_t.user_lo = v_me then v_t.user_hi else v_t.user_lo end;
  if is_blocked_pair(v_me, v_peer) then raise exception 'blocked'; end if;
  if v_t.status = 'pending' then
    if v_t.requested_by = v_me then
      if exists (select 1 from dm_messages where thread_id = p_thread_id) then
        raise exception 'waiting for accept';
      end if;
    else
      update dm_threads set status = 'accepted' where id = p_thread_id;
    end if;
  end if;
  insert into dm_messages (thread_id, sender_id, body)
  values (p_thread_id, v_me, btrim(p_body)) returning * into v_msg;
  update dm_threads
     set last_activity_at = now(),
         lo_read_at = case when user_lo = v_me then now() else lo_read_at end,
         hi_read_at = case when user_hi = v_me then now() else hi_read_at end
   where id = p_thread_id;
  return v_msg;
end $$;

create or replace function public.dm_accept(p_thread_id uuid)
returns void language sql security definer set search_path = public as $$
  update dm_threads set status = 'accepted', last_activity_at = now()
   where id = p_thread_id and status = 'pending'
     and auth.uid() in (user_lo, user_hi) and requested_by <> auth.uid();
$$;

-- 대화 나가기(요청 거절 포함): 대화와 메시지를 지운다
create or replace function public.dm_leave(p_thread_id uuid)
returns void language sql security definer set search_path = public as $$
  delete from dm_threads where id = p_thread_id and auth.uid() in (user_lo, user_hi);
$$;

create or replace function public.dm_mark_read(p_thread_id uuid)
returns void language sql security definer set search_path = public as $$
  update dm_threads
     set lo_read_at = case when user_lo = auth.uid() then now() else lo_read_at end,
         hi_read_at = case when user_hi = auth.uid() then now() else hi_read_at end
   where id = p_thread_id and auth.uid() in (user_lo, user_hi);
$$;

-- 내 대화 목록. 내가 요청했는데 아직 한마디도 안 보낸 빈 대화는 상대에게 보이지 않는다.
create or replace function public.dm_list()
returns table (
  id uuid, status text, requested_by uuid, peer_id uuid, peer_name text, peer_avatar_url text,
  last_body text, last_sender_id uuid, last_at timestamptz, unread boolean
) language sql stable security definer set search_path = public as $$
  select t.id, t.status, t.requested_by, p.peer_id, up.name::text, up.avatar_url,
         lm.body, lm.sender_id, coalesce(lm.created_at, t.last_activity_at),
         (lm.id is not null and lm.sender_id <> auth.uid()
          and lm.created_at > coalesce(case when t.user_lo = auth.uid() then t.lo_read_at else t.hi_read_at end, 'epoch'))
    from dm_threads t
    cross join lateral (select case when t.user_lo = auth.uid() then t.user_hi else t.user_lo end as peer_id) p
    left join user_profiles up on up.user_id = p.peer_id
    left join lateral (
      select m.id, m.body, m.sender_id, m.created_at from dm_messages m
       where m.thread_id = t.id order by m.created_at desc limit 1) lm on true
   where auth.uid() in (t.user_lo, t.user_hi)
     and not is_blocked_pair(auth.uid(), p.peer_id)
     and (lm.id is not null or t.requested_by = auth.uid())
   order by coalesce(lm.created_at, t.last_activity_at) desc;
$$;

create or replace function public.dm_unread_count()
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.dm_list() where unread;
$$;

-- 차단과 신고 (사람 단위)
create or replace function public.user_block(p_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_user_id is null or p_user_id = auth.uid() then return; end if;
  insert into user_blocks (blocker_id, blocked_id) values (auth.uid(), p_user_id) on conflict do nothing;
end $$;

alter table public.content_reports drop constraint if exists content_reports_target_type_check;
alter table public.content_reports add constraint content_reports_target_type_check
  check (target_type in ('worry_post', 'worry_comment', 'user'));

create or replace function public.user_report(p_user_id uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_user_id is null or p_user_id = auth.uid() then return; end if;
  insert into content_reports (target_type, target_id, reporter_id, reason)
  values ('user', p_user_id, auth.uid(), nullif(btrim(coalesce(p_reason, '')), ''))
  on conflict do nothing;
end $$;

-- 새 메시지 알림 (알림함 + 푸시)
create or replace function public.dispatch_push_on_new_dm()
returns trigger language plpgsql security definer set search_path = public, net, pg_temp as $$
declare
  v_t public.dm_threads%rowtype;
  v_peer uuid;
  v_name text;
  v_body text;
  v_url text;
begin
  select * into v_t from public.dm_threads where id = NEW.thread_id;
  if not found then return new; end if;
  v_peer := case when v_t.user_lo = NEW.sender_id then v_t.user_hi else v_t.user_lo end;
  select coalesce(name, '수련자') into v_name from public.user_profiles where user_id = NEW.sender_id;
  v_body := left(NEW.body, 80);
  insert into public.notifications (user_id, type, title, body, data)
  values (v_peer, 'dm', coalesce(v_name, '수련자'), v_body,
          jsonb_build_object('kind', 'dm', 'dm_thread_id', NEW.thread_id, 'message_id', NEW.id));
  select value into v_url from public.app_config where key = 'send_push_url';
  if v_url is not null then
    perform net.http_post(
      url := v_url,
      headers := jsonb_build_object('Content-Type', 'application/json'),
      body := jsonb_build_object(
        'user_id', v_peer, 'title', coalesce(v_name, '수련자'), 'body', v_body,
        'data', jsonb_build_object('kind', 'dm', 'dm_thread_id', NEW.thread_id, 'message_id', NEW.id))
    );
  end if;
  return new;
exception when others then
  return new;
end $$;

drop trigger if exists dm_messages_push on public.dm_messages;
create trigger dm_messages_push after insert on public.dm_messages
  for each row execute function public.dispatch_push_on_new_dm();

do $$
declare f text;
begin
  foreach f in array array[
    'set_browse_visible(boolean)', 'is_blocked_pair(uuid, uuid)', 'practitioners_browse(text, int)',
    'practitioner_profile(uuid)', 'dm_open(uuid)', 'dm_send(uuid, text)', 'dm_accept(uuid)',
    'dm_leave(uuid)', 'dm_mark_read(uuid)', 'dm_list()', 'dm_unread_count()',
    'user_block(uuid)', 'user_report(uuid, text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  revoke all on function public.dispatch_push_on_new_dm() from public, anon, authenticated;
end $$;
