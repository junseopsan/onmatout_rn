-- 상세 화면에는 인스타용 카드 대신 앱용 이미지를 내준다.
-- 앱용 이미지: 카드 뒷면에서 그림과 점, 화살표 부분만 잘라 바탕을 앱 바탕색(10,10,10)으로 맞춘 것.
-- 주소의 버전은 카드의 updated_at (BO가 앱용 이미지를 올릴 때 함께 갱신한다).
-- 저장 위치는 marketing-content/asana-cards/app/{figure}.jpg. BO가 카드를 다시 저장할 때 함께 만든다.
create or replace function public.asana_card_slides(p_asana_id uuid)
returns table (figure text, image_url text, locked boolean, open_date date)
language sql
stable
security definer
set search_path = public
as $$
  select
    c.figure,
    regexp_replace(split_part(img.u, '?', 1), '/asana-cards/.*$', '/asana-cards/app/' || c.figure || '.jpg')
      || '?v=' || floor(extract(epoch from c.updated_at))::bigint,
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
        or (c.sort = 1 and split_part(u, '?', 1) ~ ('/[0-9]{3}_' || c.image_number || '_back\.jpg$'))
      )
    order by m.post_order
    limit 1
  ) img
  where c.asana_id = p_asana_id
  order by c.sort;
$$;
