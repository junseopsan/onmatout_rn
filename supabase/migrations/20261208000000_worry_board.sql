-- 요가 고민 상담소 "함께 나누기": 익명 고민 게시판
-- - 글과 댓글은 익명으로 보인다. 다른 사용자에게 user_id 가 보이지 않도록 테이블은 본인 것만 읽게 막고,
--   목록과 상세는 security definer 함수가 user_id 를 빼고 돌려준다.
-- - AI 답은 글쓴이가 요청할 때만 (yoga-ask 의 worry_answer 모드가 service role 로 댓글을 넣는다).
-- - 선생님(user_roles.teacher)이 단 댓글은 "요가 선생님" 표시.
-- - 신고 3번이면 자동 숨김, 사용자 차단, 운영자(bo_users) 숨김/복구. (앱스토어 1.2 사용자 생성 콘텐츠)

create table if not exists public.worry_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 5 and 2000),
  is_hidden boolean not null default false,
  report_count int not null default 0,
  comment_count int not null default 0,
  ai_requested_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists worry_posts_created_idx on public.worry_posts (created_at desc);
create index if not exists worry_posts_user_idx on public.worry_posts (user_id);

create table if not exists public.worry_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.worry_posts(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade, -- AI 댓글은 null
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  author_kind text not null default 'member' check (author_kind in ('member', 'teacher', 'ai')),
  is_hidden boolean not null default false,
  report_count int not null default 0,
  helpful_count int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists worry_comments_post_idx on public.worry_comments (post_id, created_at);

create table if not exists public.worry_helpful (
  comment_id uuid not null references public.worry_comments(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('worry_post', 'worry_comment')),
  target_id uuid not null,
  reporter_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  reason text,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (target_type, target_id, reporter_id)
);

create table if not exists public.user_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);

alter table public.worry_posts enable row level security;
alter table public.worry_comments enable row level security;
alter table public.worry_helpful enable row level security;
alter table public.content_reports enable row level security;
alter table public.user_blocks enable row level security;

-- 테이블을 직접 읽는 것은 본인 것만. 다른 사람 글은 아래 함수로만 본다.
drop policy if exists worry_posts_own on public.worry_posts;
create policy worry_posts_own on public.worry_posts for select using (user_id = auth.uid());
drop policy if exists worry_posts_delete_own on public.worry_posts;
create policy worry_posts_delete_own on public.worry_posts for delete using (user_id = auth.uid());
drop policy if exists worry_comments_own on public.worry_comments;
create policy worry_comments_own on public.worry_comments for select using (user_id = auth.uid());
drop policy if exists worry_comments_delete_own on public.worry_comments;
create policy worry_comments_delete_own on public.worry_comments for delete using (user_id = auth.uid());
drop policy if exists worry_helpful_own on public.worry_helpful;
create policy worry_helpful_own on public.worry_helpful for select using (user_id = auth.uid());
drop policy if exists user_blocks_own on public.user_blocks;
create policy user_blocks_own on public.user_blocks for select using (blocker_id = auth.uid());
drop policy if exists user_blocks_delete_own on public.user_blocks;
create policy user_blocks_delete_own on public.user_blocks for delete using (blocker_id = auth.uid());
-- content_reports: 정책 없음 (함수로만 넣고, 운영자 함수로만 읽는다)

-- 거친 말 거르기. 걸리면 저장하지 않는다.
create or replace function public.worry_text_ok(p text)
returns boolean language sql immutable as $$
  select not (regexp_replace(lower(p), '\s', '', 'g') ~ '(씨발|시발|ㅅㅂ|씨팔|병신|ㅂㅅ|좆|존나|개새끼|새끼야|닥쳐|꺼져|미친년|미친놈|fuck|shit)');
$$;

create or replace function public.worry_is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.bo_users u where u.user_id = auth.uid() and u.role = 'super_admin');
$$;

-- 글 쓰기
create or replace function public.worry_create_post(p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if not public.worry_text_ok(p_body) then raise exception 'WORRY_BAD_WORDS'; end if;
  -- 도배 막기: 10분에 3개까지
  if (select count(*) from worry_posts where user_id = auth.uid() and created_at > now() - interval '10 minutes') >= 3 then
    raise exception 'WORRY_TOO_FAST';
  end if;
  insert into worry_posts (user_id, body) values (auth.uid(), btrim(p_body)) returning id into v_id;
  return v_id;
end $$;

-- 댓글 쓰기 (선생님이면 teacher 표시)
create or replace function public.worry_create_comment(p_post_id uuid, p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_kind text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if not public.worry_text_ok(p_body) then raise exception 'WORRY_BAD_WORDS'; end if;
  if not exists (select 1 from worry_posts where id = p_post_id and not is_hidden) then
    raise exception 'WORRY_NOT_FOUND';
  end if;
  if (select count(*) from worry_comments where user_id = auth.uid() and created_at > now() - interval '1 minute') >= 5 then
    raise exception 'WORRY_TOO_FAST';
  end if;
  v_kind := case when exists (select 1 from user_roles where user_id = auth.uid() and role = 'teacher')
                 then 'teacher' else 'member' end;
  insert into worry_comments (post_id, user_id, body, author_kind)
  values (p_post_id, auth.uid(), btrim(p_body), v_kind) returning id into v_id;
  update worry_posts set comment_count = comment_count + 1 where id = p_post_id;
  return v_id;
end $$;

-- 목록 (차단한 사람, 숨긴 글 제외). user_id 는 돌려주지 않는다.
create or replace function public.worry_list_posts(p_before timestamptz default null, p_limit int default 20, p_mine boolean default false)
returns table (id uuid, body text, comment_count int, created_at timestamptz, is_mine boolean, has_ai boolean, has_teacher boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.body, p.comment_count, p.created_at, p.user_id = auth.uid(),
    exists (select 1 from worry_comments c where c.post_id = p.id and c.author_kind = 'ai' and not c.is_hidden),
    exists (select 1 from worry_comments c where c.post_id = p.id and c.author_kind = 'teacher' and not c.is_hidden)
  from worry_posts p
  where auth.uid() is not null
    and (not p.is_hidden or p.user_id = auth.uid())
    and not exists (select 1 from user_blocks b where b.blocker_id = auth.uid() and b.blocked_id = p.user_id)
    and (p_before is null or p.created_at < p_before)
    and (not p_mine or p.user_id = auth.uid())
  order by p.created_at desc
  limit least(greatest(p_limit, 1), 50);
$$;

-- 글 하나
create or replace function public.worry_get_post(p_post_id uuid)
returns table (id uuid, body text, comment_count int, created_at timestamptz, is_mine boolean, is_hidden boolean, ai_requested boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.body, p.comment_count, p.created_at, p.user_id = auth.uid(), p.is_hidden, p.ai_requested_at is not null
  from worry_posts p
  where p.id = p_post_id and auth.uid() is not null
    and (not p.is_hidden or p.user_id = auth.uid())
    and not exists (select 1 from user_blocks b where b.blocker_id = auth.uid() and b.blocked_id = p.user_id);
$$;

-- 댓글 목록
create or replace function public.worry_list_comments(p_post_id uuid)
returns table (id uuid, body text, author_kind text, is_post_author boolean, is_mine boolean, helpful_count int, i_found_helpful boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, c.body, c.author_kind,
    c.user_id is not null and c.user_id = p.user_id,
    c.user_id = auth.uid(),
    c.helpful_count,
    exists (select 1 from worry_helpful h where h.comment_id = c.id and h.user_id = auth.uid()),
    c.created_at
  from worry_comments c join worry_posts p on p.id = c.post_id
  where c.post_id = p_post_id and auth.uid() is not null
    and (not c.is_hidden or c.user_id = auth.uid())
    and (c.user_id is null or not exists (select 1 from user_blocks b where b.blocker_id = auth.uid() and b.blocked_id = c.user_id))
  order by c.created_at;
$$;

-- 도움됐어요 켜고 끄기. 켜진 상태를 돌려준다.
create or replace function public.worry_toggle_helpful(p_comment_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if exists (select 1 from worry_helpful where comment_id = p_comment_id and user_id = auth.uid()) then
    delete from worry_helpful where comment_id = p_comment_id and user_id = auth.uid();
    update worry_comments set helpful_count = greatest(helpful_count - 1, 0) where id = p_comment_id;
    return false;
  end if;
  insert into worry_helpful (comment_id, user_id) values (p_comment_id, auth.uid());
  update worry_comments set helpful_count = helpful_count + 1 where id = p_comment_id;
  return true;
end $$;

-- 내 댓글 지우기 (글의 댓글 수도 줄인다)
create or replace function public.worry_delete_comment(p_comment_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_post uuid;
begin
  delete from worry_comments where id = p_comment_id and user_id = auth.uid() returning post_id into v_post;
  if v_post is not null then
    update worry_posts set comment_count = greatest(comment_count - 1, 0) where id = v_post;
  end if;
end $$;

-- 신고. 3번 쌓이면 숨긴다.
create or replace function public.worry_report(p_target_type text, p_target_id uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into content_reports (target_type, target_id, reporter_id, reason)
  values (p_target_type, p_target_id, auth.uid(), left(p_reason, 300))
  on conflict (target_type, target_id, reporter_id) do nothing;
  if not found then return; end if;
  if p_target_type = 'worry_post' then
    update worry_posts set report_count = report_count + 1,
      is_hidden = is_hidden or report_count + 1 >= 3
    where id = p_target_id;
  elsif p_target_type = 'worry_comment' then
    update worry_comments set report_count = report_count + 1,
      is_hidden = is_hidden or report_count + 1 >= 3
    where id = p_target_id;
  end if;
end $$;

-- 글이나 댓글을 쓴 사람 차단 (누군지는 서버에서만 안다)
create or replace function public.worry_block_author(p_target_type text, p_target_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_target_type = 'worry_post' then
    select user_id into v_uid from worry_posts where id = p_target_id;
  else
    select user_id into v_uid from worry_comments where id = p_target_id;
  end if;
  if v_uid is null or v_uid = auth.uid() then return; end if;
  insert into user_blocks (blocker_id, blocked_id) values (auth.uid(), v_uid) on conflict do nothing;
end $$;

-- 운영자: 신고된 글과 댓글
create or replace function public.worry_admin_reported()
returns table (target_type text, target_id uuid, post_id uuid, body text, report_count int, is_hidden boolean, reasons text[], last_reported_at timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.worry_is_staff() then raise exception 'forbidden'; end if;
  return query
  select 'worry_post'::text, p.id, p.id, p.body, p.report_count, p.is_hidden,
    array(select r.reason from content_reports r where r.target_type = 'worry_post' and r.target_id = p.id and r.reason is not null),
    (select max(r.created_at) from content_reports r where r.target_type = 'worry_post' and r.target_id = p.id),
    p.created_at
  from worry_posts p where p.report_count > 0 or p.is_hidden
  union all
  select 'worry_comment'::text, c.id, c.post_id, c.body, c.report_count, c.is_hidden,
    array(select r.reason from content_reports r where r.target_type = 'worry_comment' and r.target_id = c.id and r.reason is not null),
    (select max(r.created_at) from content_reports r where r.target_type = 'worry_comment' and r.target_id = c.id),
    c.created_at
  from worry_comments c where c.report_count > 0 or c.is_hidden
  order by 8 desc nulls last;
end $$;

-- 운영자: 숨기기 / 다시 보이기
create or replace function public.worry_admin_set_hidden(p_target_type text, p_target_id uuid, p_hidden boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.worry_is_staff() then raise exception 'forbidden'; end if;
  if p_target_type = 'worry_post' then
    update worry_posts set is_hidden = p_hidden, report_count = case when p_hidden then report_count else 0 end where id = p_target_id;
  else
    update worry_comments set is_hidden = p_hidden, report_count = case when p_hidden then report_count else 0 end where id = p_target_id;
  end if;
  update content_reports set resolved_at = now() where target_type = p_target_type and target_id = p_target_id and resolved_at is null;
end $$;

revoke all on function public.worry_admin_reported() from public, anon;
revoke all on function public.worry_admin_set_hidden(text, uuid, boolean) from public, anon;
grant execute on function public.worry_create_post(text), public.worry_create_comment(uuid, text),
  public.worry_list_posts(timestamptz, int, boolean), public.worry_get_post(uuid), public.worry_list_comments(uuid),
  public.worry_toggle_helpful(uuid), public.worry_delete_comment(uuid), public.worry_report(text, uuid, text),
  public.worry_block_author(text, uuid), public.worry_admin_reported(), public.worry_admin_set_hidden(text, uuid, boolean)
  to authenticated;

-- AI 댓글을 넣은 뒤 댓글 수 올리기 (yoga-ask 가 service role 로만 부른다)
create or replace function public.worry_bump_comment_count(p_post_id uuid)
returns void language sql security definer set search_path = public as $$
  update worry_posts set comment_count = comment_count + 1 where id = p_post_id;
$$;
revoke all on function public.worry_bump_comment_count(uuid) from public, anon, authenticated;
grant execute on function public.worry_bump_comment_count(uuid) to service_role;
