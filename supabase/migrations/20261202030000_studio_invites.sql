-- 요가원 초대: 가입한 사용자를 근처에서 찾거나 닉네임으로 검색해 초대한다.
-- 초대받은 사람이 수락해야 수련생으로 연결된다. 전화번호는 어디에도 노출하지 않는다.

alter table public.user_profiles
  add column if not exists discoverable boolean not null default false;

-- 위치는 함수로만 읽고 쓴다 (정책 없음 = 직접 접근 불가)
create table if not exists public.user_locations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  updated_at timestamptz not null default now()
);
alter table public.user_locations enable row level security;

create table if not exists public.student_invites (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.pivot_studios(id) on delete cascade,
  invited_by uuid not null references auth.users(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (studio_id, user_id)
);
create index if not exists student_invites_user_idx on public.student_invites (user_id, status);
alter table public.student_invites enable row level security;

drop policy if exists student_invites_select on public.student_invites;
create policy student_invites_select on public.student_invites
  for select to authenticated
  using (user_id = auth.uid() or public.is_studio_staff(studio_id));

-- 근처에서 나를 보이게 할지
create or replace function public.set_discoverable(p_on boolean)
returns void language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if auth.uid() is null then raise exception 'LOGIN_REQUIRED' using errcode = '42501'; end if;
  update user_profiles set discoverable = coalesce(p_on, false), updated_at = now() where user_id = auth.uid();
  if not coalesce(p_on, false) then
    delete from user_locations where user_id = auth.uid();
  end if;
end $$;

create or replace function public.update_my_location(p_lat double precision, p_lng double precision)
returns void language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if auth.uid() is null then raise exception 'LOGIN_REQUIRED' using errcode = '42501'; end if;
  if p_lat is null or p_lng is null or abs(p_lat) > 90 or abs(p_lng) > 180 then
    raise exception 'BAD_LOCATION';
  end if;
  insert into user_locations (user_id, lat, lng, updated_at)
  values (auth.uid(), p_lat, p_lng, now())
  on conflict (user_id) do update set lat = excluded.lat, lng = excluded.lng, updated_at = now();
end $$;

-- 근처의 가입자 (보이기를 켠 사람만, 최근 7일 안에 위치를 남긴 사람만). 거리만 돌려주고 좌표는 돌려주지 않는다.
create or replace function public.find_nearby_users(
  p_studio_id uuid, p_lat double precision, p_lng double precision, p_radius_m integer default 300
) returns table (user_id uuid, nickname text, avatar_url text, distance_m integer, is_member boolean, invited boolean)
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if auth.uid() is null or not is_studio_staff(p_studio_id) then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  return query
  select x.user_id, x.name::text, x.avatar_url::text, x.d::integer,
         exists (select 1 from student_profiles sp
                  where sp.studio_id = p_studio_id and sp.user_id = x.user_id and sp.status <> 'archived'),
         exists (select 1 from student_invites si
                  where si.studio_id = p_studio_id and si.user_id = x.user_id and si.status = 'pending')
  from (
    select up.user_id, up.name, up.avatar_url,
           2 * 6371000 * asin(sqrt(
             power(sin(radians(ul.lat - p_lat) / 2), 2) +
             cos(radians(p_lat)) * cos(radians(ul.lat)) * power(sin(radians(ul.lng - p_lng) / 2), 2)
           )) as d
    from user_locations ul
    join user_profiles up on up.user_id = ul.user_id
    where up.discoverable
      and ul.updated_at > now() - interval '7 days'
      and ul.user_id <> auth.uid()
      and up.name is not null
  ) x
  where x.d <= least(greatest(coalesce(p_radius_m, 300), 50), 2000)
  order by x.d asc
  limit 50;
end $$;

-- 닉네임으로 가입자 검색 (두 글자 이상). 닉네임과 프로필 사진만 돌려준다.
create or replace function public.search_users_to_invite(p_studio_id uuid, p_query text)
returns table (user_id uuid, nickname text, avatar_url text, is_member boolean, invited boolean)
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare
  v_q text := btrim(coalesce(p_query, ''));
begin
  if auth.uid() is null or not is_studio_staff(p_studio_id) then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if char_length(v_q) < 2 then return; end if;
  v_q := replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_');
  return query
  select up.user_id, up.name::text, up.avatar_url::text,
         exists (select 1 from student_profiles sp
                  where sp.studio_id = p_studio_id and sp.user_id = up.user_id and sp.status <> 'archived'),
         exists (select 1 from student_invites si
                  where si.studio_id = p_studio_id and si.user_id = up.user_id and si.status = 'pending')
  from user_profiles up
  where up.name ilike '%' || v_q || '%'
    and up.user_id <> auth.uid()
  order by (lower(up.name) = lower(btrim(p_query))) desc, char_length(up.name) asc, up.name asc
  limit 20;
end $$;

-- 초대 보내기: 알림함에 넣고 푸시를 보낸다
create or replace function public.invite_user_to_studio(p_studio_id uuid, p_user_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'net', 'pg_temp' as $$
declare
  v_studio pivot_studios;
  v_invite student_invites;
  v_url text;
  v_title text := '요가원 초대';
  v_body text;
begin
  if auth.uid() is null or not is_studio_staff(p_studio_id) then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if p_user_id is null or p_user_id = auth.uid() then raise exception 'BAD_TARGET'; end if;
  if not exists (select 1 from user_profiles where user_id = p_user_id) then raise exception 'USER_NOT_FOUND'; end if;
  select * into v_studio from pivot_studios where id = p_studio_id;
  if v_studio.id is null then raise exception 'STUDIO_NOT_FOUND'; end if;

  if exists (select 1 from student_profiles
              where studio_id = p_studio_id and user_id = p_user_id and status <> 'archived') then
    return jsonb_build_object('status', 'already_member');
  end if;

  select * into v_invite from student_invites where studio_id = p_studio_id and user_id = p_user_id;
  if v_invite.id is not null and v_invite.status = 'pending' then
    return jsonb_build_object('status', 'pending', 'invite_id', v_invite.id);
  end if;
  -- 거절한 사람에게 하루 안에 다시 보내지 않는다
  if v_invite.id is not null and v_invite.status = 'declined'
     and v_invite.decided_at > now() - interval '1 day' then
    return jsonb_build_object('status', 'declined_recently');
  end if;

  insert into student_invites (studio_id, invited_by, user_id, status, created_at, decided_at)
  values (p_studio_id, auth.uid(), p_user_id, 'pending', now(), null)
  on conflict (studio_id, user_id)
  do update set status = 'pending', invited_by = excluded.invited_by, created_at = now(), decided_at = null
  returning * into v_invite;

  v_body := v_studio.name || '에서 초대했어요.';
  insert into notifications (user_id, type, title, body, data)
  values (p_user_id, 'student_invite', v_title, v_body,
          jsonb_build_object('invite_id', v_invite.id, 'studio_id', p_studio_id, 'studio_name', v_studio.name));

  begin
    select value into v_url from app_config where key = 'send_push_url';
    if v_url is not null then
      perform net.http_post(
        url := v_url,
        headers := jsonb_build_object('Content-Type', 'application/json'),
        body := jsonb_build_object('user_id', p_user_id, 'title', v_title, 'body', v_body,
                                   'data', jsonb_build_object('invite_id', v_invite.id))
      );
    end if;
  exception when others then
    null; -- 푸시가 실패해도 초대는 남는다
  end;

  return jsonb_build_object('status', 'invited', 'invite_id', v_invite.id);
end $$;

-- 초대 수락: 초대 코드로 가입할 때와 같은 경로로 연결한다
create or replace function public.accept_student_invite(p_invite_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare
  v_invite student_invites;
  v_studio pivot_studios;
  v_res jsonb;
begin
  if auth.uid() is null then raise exception 'LOGIN_REQUIRED' using errcode = '42501'; end if;
  select * into v_invite from student_invites where id = p_invite_id and user_id = auth.uid();
  if v_invite.id is null then raise exception 'INVITE_NOT_FOUND'; end if;
  if v_invite.status <> 'pending' then raise exception 'INVITE_CLOSED'; end if;
  select * into v_studio from pivot_studios where id = v_invite.studio_id;
  if v_studio.id is null then raise exception 'STUDIO_NOT_FOUND'; end if;

  -- 예전에 내보내진 기록이 있으면 되살린다
  update student_profiles set status = 'active', updated_at = now()
   where studio_id = v_studio.id and user_id = auth.uid() and status = 'archived';

  v_res := join_studio_by_code(v_studio.invite_code, auth.uid(), null);
  update student_invites set status = 'accepted', decided_at = now() where id = v_invite.id;
  return v_res;
end $$;

create or replace function public.decline_student_invite(p_invite_id uuid)
returns void language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if auth.uid() is null then raise exception 'LOGIN_REQUIRED' using errcode = '42501'; end if;
  update student_invites set status = 'declined', decided_at = now()
   where id = p_invite_id and user_id = auth.uid() and status = 'pending';
end $$;

revoke all on function public.set_discoverable(boolean) from public, anon;
revoke all on function public.update_my_location(double precision, double precision) from public, anon;
revoke all on function public.find_nearby_users(uuid, double precision, double precision, integer) from public, anon;
revoke all on function public.search_users_to_invite(uuid, text) from public, anon;
revoke all on function public.invite_user_to_studio(uuid, uuid) from public, anon;
revoke all on function public.accept_student_invite(uuid) from public, anon;
revoke all on function public.decline_student_invite(uuid) from public, anon;
grant execute on function public.set_discoverable(boolean) to authenticated;
grant execute on function public.update_my_location(double precision, double precision) to authenticated;
grant execute on function public.find_nearby_users(uuid, double precision, double precision, integer) to authenticated;
grant execute on function public.search_users_to_invite(uuid, text) to authenticated;
grant execute on function public.invite_user_to_studio(uuid, uuid) to authenticated;
grant execute on function public.accept_student_invite(uuid) to authenticated;
grant execute on function public.decline_student_invite(uuid) to authenticated;
