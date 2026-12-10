-- 내 고민 글 고치기. 올릴 때와 같은 검사(거친 표현, 사진 수와 주소)를 한다.
-- 숨겨진 글과 남의 글은 고칠 수 없다. 고친 시각은 edited_at 에 남긴다.
alter table public.worry_posts add column if not exists edited_at timestamptz;

create or replace function public.worry_update_post(p_post_id uuid, p_body text, p_photos text[] default '{}'::text[])
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_photos text[] := coalesce(p_photos, '{}');
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if not public.worry_text_ok(p_body) then raise exception 'WORRY_BAD_WORDS'; end if;
  if cardinality(v_photos) > 4 then raise exception 'WORRY_TOO_MANY_PHOTOS'; end if;
  if exists (select 1 from unnest(v_photos) u where u !~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/worry-photos/p/[A-Za-z0-9_-]+\.(jpg|png)$') then
    raise exception 'WORRY_BAD_PHOTO';
  end if;
  update worry_posts
     set body = btrim(p_body), photos = v_photos, edited_at = now()
   where id = p_post_id and user_id = auth.uid() and not is_hidden;
  if not found then raise exception 'WORRY_NOT_FOUND'; end if;
end $function$;

revoke all on function public.worry_update_post(uuid, text, text[]) from public;
grant execute on function public.worry_update_post(uuid, text, text[]) to authenticated;
