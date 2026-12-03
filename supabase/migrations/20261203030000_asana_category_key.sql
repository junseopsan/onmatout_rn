-- 아사나 분류를 카드에서 정리한 9가지로 맞춘다.
-- 좌법, 스탠딩, 전굴, 후굴, 비틀기, 밸런스, 암밸런스, 역자세, 휴식
-- 예전 앱이 읽는 category_name_en 은 그대로 두고, 새 열 category_key 에 담는다.
-- 카드(asana_cards.category)가 있으면 그 값이 우선이고, 카드가 아직 없는 아사나는 카드 초안 표의 분류를 쓴다.

alter table public.asanas add column if not exists category_key text;

create or replace function public.asana_category_key(label text)
returns text language sql immutable as $$
  select case btrim(label)
    when '좌법' then 'Seated' when '스탠딩' then 'Standing' when '밸런스' then 'Balance'
    when '전굴' then 'ForwardBend' when '후굴' then 'BackBend' when '비틀기' then 'Twist'
    when '역자세' then 'Inversion' when '암밸런스' then 'Armbalance' when '휴식' then 'Rest'
  end
$$;

-- 1) 카드 초안 표의 분류
update public.asanas a set category_key = v.k
from (values
  ('031','Seated'), ('186','Seated'), ('114','Seated'), ('116','Seated'), ('025','Seated'), ('027','Seated'),
  ('026','Seated'), ('030','Seated'), ('112','Seated'), ('119','Seated'), ('115','Seated'), ('001','Standing'),
  ('185','Standing'), ('019','Standing'), ('003','Standing'), ('004','Standing'), ('045','Standing'), ('046','Standing'),
  ('086','Standing'), ('090','Standing'), ('127','Standing'), ('006','ForwardBend'), ('009','ForwardBend'), ('011','ForwardBend'),
  ('077','ForwardBend'), ('051','ForwardBend'), ('050','ForwardBend'), ('049','ForwardBend'), ('012','ForwardBend'), ('078','ForwardBend'),
  ('079','ForwardBend'), ('080','ForwardBend'), ('013','ForwardBend'), ('016','ForwardBend'), ('032','ForwardBend'), ('042','ForwardBend'),
  ('034','ForwardBend'), ('121','ForwardBend'), ('122','ForwardBend'), ('055','ForwardBend'), ('056','ForwardBend'), ('029','ForwardBend'),
  ('092','ForwardBend'), ('133','ForwardBend'), ('088','ForwardBend'), ('089','ForwardBend'), ('093','ForwardBend'), ('041','ForwardBend'),
  ('120','ForwardBend'), ('076','ForwardBend'), ('037','ForwardBend'), ('149','ForwardBend'), ('150','ForwardBend'), ('132','ForwardBend'),
  ('065','ForwardBend'), ('151','ForwardBend'), ('152','ForwardBend'), ('153','ForwardBend'), ('154','ForwardBend'), ('100','ForwardBend'),
  ('157','ForwardBend'), ('101','ForwardBend'), ('159','ForwardBend'), ('160','ForwardBend'), ('104','ForwardBend'), ('103','ForwardBend'),
  ('007','BackBend'), ('018','BackBend'), ('002','BackBend'), ('176','BackBend'), ('110','BackBend'), ('081','BackBend'),
  ('017','BackBend'), ('125','BackBend'), ('123','BackBend'), ('021','BackBend'), ('023','BackBend'), ('024','BackBend'),
  ('028','BackBend'), ('117','BackBend'), ('113','BackBend'), ('181','BackBend'), ('140','BackBend'), ('022','BackBend'),
  ('175','BackBend'), ('161','BackBend'), ('038','BackBend'), ('118','BackBend'), ('109','BackBend'), ('128','BackBend'),
  ('126','BackBend'), ('171','BackBend'), ('172','BackBend'), ('173','BackBend'), ('174','BackBend'), ('141','BackBend'),
  ('142','BackBend'), ('143','BackBend'), ('144','BackBend'), ('145','BackBend'), ('146','BackBend'), ('177','BackBend'),
  ('180','BackBend'), ('179','BackBend'), ('178','BackBend'), ('147','BackBend'), ('148','BackBend'), ('137','Twist'),
  ('138','Twist'), ('057','Twist'), ('033','Twist'), ('091','Twist'), ('014','Twist'), ('015','Twist'),
  ('058','Twist'), ('136','Twist'), ('020','Balance'), ('035','Balance'), ('005','Balance'), ('047','Balance'),
  ('083','Balance'), ('054','Balance'), ('008','Balance'), ('184','Balance'), ('085','Balance'), ('036','Balance'),
  ('131','Balance'), ('124','Balance'), ('130','Balance'), ('043','Balance'), ('134','Balance'), ('044','Balance'),
  ('087','Balance'), ('048','Balance'), ('135','Balance'), ('010','Armbalance'), ('165','Armbalance'), ('039','Armbalance'),
  ('111','Armbalance'), ('040','Armbalance'), ('170','Armbalance'), ('105','Armbalance'), ('139','Armbalance'), ('166','Armbalance'),
  ('167','Armbalance'), ('168','Armbalance'), ('169','Armbalance'), ('099','Armbalance'), ('129','Armbalance'), ('163','Armbalance'),
  ('155','Armbalance'), ('164','Armbalance'), ('070','Inversion'), ('071','Inversion'), ('074','Inversion'), ('075','Inversion'),
  ('094','Inversion'), ('096','Inversion'), ('097','Inversion'), ('095','Inversion'), ('098','Inversion'), ('072','Inversion'),
  ('073','Inversion'), ('069','Inversion'), ('108','Inversion'), ('106','Inversion'), ('107','Inversion'), ('059','Inversion'),
  ('052','Inversion'), ('053','Inversion'), ('061','Inversion'), ('062','Inversion'), ('060','Inversion'), ('084','Inversion'),
  ('063','Inversion'), ('064','Inversion'), ('066','Inversion'), ('067','Inversion'), ('068','Inversion'), ('183','Inversion'),
  ('187','Rest'), ('082','Rest'), ('182','Rest')
) as v(num, k)
where a.image_number = v.num;

-- 2) 카드가 있으면 카드의 분류가 우선
update public.asanas a set category_key = c.k
from (
  select asana_id, min(public.asana_category_key(category)) as k
  from public.asana_cards where asana_id is not null group by asana_id
) c
where c.asana_id = a.id and c.k is not null;

-- 3) BO 에서 카드 분류를 고치면 아사나에도 반영
create or replace function public.sync_asana_category_key()
returns trigger language plpgsql security definer set search_path = public as $$
declare k text := public.asana_category_key(new.category);
begin
  if new.asana_id is not null and k is not null then
    update public.asanas set category_key = k where id = new.asana_id and category_key is distinct from k;
  end if;
  return new;
end $$;

drop trigger if exists trg_sync_asana_category_key on public.asana_cards;
create trigger trg_sync_asana_category_key
after insert or update of category, asana_id on public.asana_cards
for each row execute function public.sync_asana_category_key();
