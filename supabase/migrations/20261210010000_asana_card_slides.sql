-- 아사나 상세 화면 슬라이드 끝에 붙일 카드 뒷면 이미지(점, 화살표가 들어간 인스타 게시용).
-- 열린 카드: 확인을 마쳤거나(checked, done) 인스타에 이미 게시된 카드.
-- 잠긴 카드: 그 밖의 카드. 앱에서 흐리게 보이고 게시 예정일(open_date, 한국 날짜)을 알려 준다.
drop function if exists public.asana_confirmed_card_images(uuid);

create or replace function public.asana_card_slides(p_asana_id uuid)
returns table (figure text, image_url text, locked boolean, open_date date)
language sql
stable
security definer
set search_path = public
as $$
  select
    c.figure,
    img.u,
    not (c.status in ('checked', 'done') or img.mstatus = 'posted'),
    (img.scheduled_at at time zone 'Asia/Seoul')::date
  from asana_cards c
  cross join lateral (
    select u, m.status as mstatus, m.scheduled_at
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
  order by c.sort;
$$;

revoke all on function public.asana_card_slides(uuid) from public;
grant execute on function public.asana_card_slides(uuid) to anon, authenticated;
