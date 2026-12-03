-- 아사나 상세에 보여 줄 아사나 카드 이미지(앞면, 뒷면). 인스타그램에 이미 게시된 카드만 돌려준다.
create or replace function public.get_asana_card_images(p_asana_id uuid)
returns text[] language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select image_urls
    from marketing_contents
   where channel = 'instagram' and status = 'posted' and asana_id = p_asana_id
     and image_urls is not null and array_length(image_urls, 1) >= 1
   order by posted_at desc
   limit 1;
$$;
revoke all on function public.get_asana_card_images(uuid) from public;
grant execute on function public.get_asana_card_images(uuid) to anon, authenticated;
