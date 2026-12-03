-- 암밸런스는 "다리를 띄워 두 손으로 버티는 동작"으로 본다 (2026-12-03 결정).
-- 한 손과 발이 바닥에 닿는 사이드 플랭크 계열 4개는 밸런스로 옮기고, 순서는 밸런스 묶음의 끝(차투랑가단다아사나 다음)에 둔다.
-- 바시스타아사나(129), 카샤파아사나(163), 칼라 바이라바아사나(155), 비스바미트라아사나(164)

update public.asana_cards set category = '밸런스'
where image_number in ('129','163','155','164') and category = '암밸런스';

update public.asanas set category_key = 'Balance'
where image_number in ('129','163','155','164');

-- 137~148 (암밸런스 12개)은 4칸 뒤로, 149~152 (옮긴 4개)는 137~140 으로
update public.asanas
set card_order = case when card_order between 137 and 148 then card_order + 4 else card_order - 12 end
where card_order between 137 and 152;
