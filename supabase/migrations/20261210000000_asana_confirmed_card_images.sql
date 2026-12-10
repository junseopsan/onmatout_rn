-- 아사나 상세 화면 슬라이드 끝에 붙일 카드 뒷면 이미지(점, 화살표가 들어간 인스타 게시용).
-- asana_cards 는 운영자만 읽을 수 있어서, 확인을 마친 카드(checked, done)의 이미지 주소만 내준다.
create or replace function public.asana_confirmed_card_images(p_asana_id uuid)
returns table (figure text, image_url text)
language sql
stable
security definer
set search_path = public
as $$
  select c.figure, img.u
  from asana_cards c
  cross join lateral (
    select u
    from marketing_contents m, unnest(m.image_urls) as u
    where m.asana_id = c.asana_id
      and m.channel = 'instagram'
      and (
        split_part(u, '?', 1) ~ ('/[0-9]{3}_' || c.figure || '_back\.jpg$')
        -- 그림 번호만 쓰던 예전 파일 이름 (예: 001_031_back.jpg)
        or (c.sort = 1 and split_part(u, '?', 1) ~ ('/[0-9]{3}_' || c.image_number || '_back\.jpg$'))
      )
    order by m.post_order
    limit 1
  ) img
  where c.asana_id = p_asana_id
    and c.status in ('checked', 'done')
  order by c.sort;
$$;

revoke all on function public.asana_confirmed_card_images(uuid) from public;
grant execute on function public.asana_confirmed_card_images(uuid) to anon, authenticated;
