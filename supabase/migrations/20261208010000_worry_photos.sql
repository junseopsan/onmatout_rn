-- 고민 글 사진 (최대 4장). 익명이라 경로에 user_id 를 넣지 않는다 (올린 사람은 storage.objects.owner 에만 남는다).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('worry-photos', 'worry-photos', true, 8388608, array['image/jpeg', 'image/png'])
on conflict (id) do update set public = true, file_size_limit = 8388608, allowed_mime_types = array['image/jpeg', 'image/png'];

drop policy if exists "worry photos insert" on storage.objects;
create policy "worry photos insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'worry-photos' and (storage.foldername(name))[1] = 'p');
drop policy if exists "worry photos read" on storage.objects;
create policy "worry photos read" on storage.objects for select
  using (bucket_id = 'worry-photos');
drop policy if exists "worry photos delete own" on storage.objects;
create policy "worry photos delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'worry-photos' and owner = auth.uid());

alter table public.worry_posts add column if not exists photos text[] not null default '{}';

drop function if exists public.worry_create_post(text);
create or replace function public.worry_create_post(p_body text, p_photos text[] default '{}')
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_photos text[] := coalesce(p_photos, '{}');
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if not public.worry_text_ok(p_body) then raise exception 'WORRY_BAD_WORDS'; end if;
  if cardinality(v_photos) > 4 then raise exception 'WORRY_TOO_MANY_PHOTOS'; end if;
  -- 우리 저장소에 올린 사진만 받는다
  if exists (select 1 from unnest(v_photos) u where u !~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/worry-photos/p/[A-Za-z0-9_-]+\.(jpg|png)$') then
    raise exception 'WORRY_BAD_PHOTO';
  end if;
  if (select count(*) from worry_posts where user_id = auth.uid() and created_at > now() - interval '10 minutes') >= 3 then
    raise exception 'WORRY_TOO_FAST';
  end if;
  insert into worry_posts (user_id, body, photos) values (auth.uid(), btrim(p_body), v_photos) returning id into v_id;
  return v_id;
end $$;
grant execute on function public.worry_create_post(text, text[]) to authenticated;

drop function if exists public.worry_list_posts(timestamptz, int, boolean);
create or replace function public.worry_list_posts(p_before timestamptz default null, p_limit int default 20, p_mine boolean default false)
returns table (id uuid, body text, comment_count int, created_at timestamptz, is_mine boolean, has_ai boolean, has_teacher boolean, photos text[])
language sql stable security definer set search_path = public as $$
  select p.id, p.body, p.comment_count, p.created_at, p.user_id = auth.uid(),
    exists (select 1 from worry_comments c where c.post_id = p.id and c.author_kind = 'ai' and not c.is_hidden),
    exists (select 1 from worry_comments c where c.post_id = p.id and c.author_kind = 'teacher' and not c.is_hidden),
    p.photos
  from worry_posts p
  where auth.uid() is not null
    and (not p.is_hidden or p.user_id = auth.uid())
    and not exists (select 1 from user_blocks b where b.blocker_id = auth.uid() and b.blocked_id = p.user_id)
    and (p_before is null or p.created_at < p_before)
    and (not p_mine or p.user_id = auth.uid())
  order by p.created_at desc
  limit least(greatest(p_limit, 1), 50);
$$;
grant execute on function public.worry_list_posts(timestamptz, int, boolean) to authenticated;

drop function if exists public.worry_get_post(uuid);
create or replace function public.worry_get_post(p_post_id uuid)
returns table (id uuid, body text, comment_count int, created_at timestamptz, is_mine boolean, is_hidden boolean, ai_requested boolean, photos text[])
language sql stable security definer set search_path = public as $$
  select p.id, p.body, p.comment_count, p.created_at, p.user_id = auth.uid(), p.is_hidden, p.ai_requested_at is not null, p.photos
  from worry_posts p
  where p.id = p_post_id and auth.uid() is not null
    and (not p.is_hidden or p.user_id = auth.uid())
    and not exists (select 1 from user_blocks b where b.blocker_id = auth.uid() and b.blocked_id = p.user_id);
$$;
grant execute on function public.worry_get_post(uuid) to authenticated;

-- 운영자 목록에도 사진
drop function if exists public.worry_admin_reported();
create or replace function public.worry_admin_reported()
returns table (target_type text, target_id uuid, post_id uuid, body text, report_count int, is_hidden boolean, reasons text[], last_reported_at timestamptz, created_at timestamptz, photos text[])
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.worry_is_staff() then raise exception 'forbidden'; end if;
  return query
  select 'worry_post'::text, p.id, p.id, p.body, p.report_count, p.is_hidden,
    array(select r.reason from content_reports r where r.target_type = 'worry_post' and r.target_id = p.id and r.reason is not null),
    (select max(r.created_at) from content_reports r where r.target_type = 'worry_post' and r.target_id = p.id),
    p.created_at, p.photos
  from worry_posts p where p.report_count > 0 or p.is_hidden
  union all
  select 'worry_comment'::text, c.id, c.post_id, c.body, c.report_count, c.is_hidden,
    array(select r.reason from content_reports r where r.target_type = 'worry_comment' and r.target_id = c.id and r.reason is not null),
    (select max(r.created_at) from content_reports r where r.target_type = 'worry_comment' and r.target_id = c.id),
    c.created_at, '{}'::text[]
  from worry_comments c where c.report_count > 0 or c.is_hidden
  order by 8 desc nulls last;
end $$;
revoke all on function public.worry_admin_reported() from public, anon;
grant execute on function public.worry_admin_reported() to authenticated;
