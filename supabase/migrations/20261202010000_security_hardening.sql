-- 보안 점검(2026-12-02) 1차. 이미 배포된 앱이 깨지지 않는 범위에서 먼저 막는다.
--  1) user_profiles: 로그인하지 않은 사람(anon)의 전체 읽기 차단
--  2) 닉네임 중복 확인 함수, 공개용 프로필 뷰(이름, 사진만) 추가 — 새 앱은 이것만 쓴다
--  3) join_studio_by_code: 호출자 본인만, 전화번호는 서버가 인증된 번호에서 직접 읽음
--  4) student_check_in: 내보낸(archived) 수련생만 막고, 일시정지 등은 출석 허용
-- 2차(새 앱이 충분히 퍼진 뒤): user_profiles 의 "모두 읽기" 정책 삭제.

-- 1) 닉네임 중복 확인용으로 열려 있던 "(auth.uid() = user_id) OR true" 정책: 대상에서 anon 제거
drop policy if exists "Users can check nickname availability" on public.user_profiles;
create policy "Users can check nickname availability" on public.user_profiles
  for select to authenticated using (true);

-- 2) 새 앱용: 전체 목록을 내려받지 않고 서버에서 확인
create or replace function public.is_nickname_taken(p_name text, p_exclude_user_id uuid default null)
returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.user_profiles
     where lower(btrim(name)) = lower(btrim(p_name))
       and (p_exclude_user_id is null or user_id <> p_exclude_user_id)
  );
$$;
revoke execute on function public.is_nickname_taken(text, uuid) from public, anon;
grant execute on function public.is_nickname_taken(text, uuid) to authenticated;

-- 다른 사람에게 보여도 되는 칸만(이름, 사진). 전화번호, 이메일은 없다.
create or replace view public.public_profiles as
  select user_id, name, avatar_url from public.user_profiles;
revoke all on public.public_profiles from public, anon;
grant select on public.public_profiles to authenticated;

-- 3) 요가원 가입: p_user_id 는 본인이어야 하고, 전화번호는 클라이언트 값을 믿지 않는다
create or replace function public.join_studio_by_code(p_code text, p_user_id uuid, p_phone_variants text[])
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_uid     uuid := auth.uid();
  v_studio  pivot_studios;
  v_profile student_profiles;
  v_name    text;
  v_auth_ph text;
  v_local   text;   -- 010xxxxxxxx
  v_phone   text;   -- 010-xxxx-xxxx
  v_vars    text[] := '{}';
begin
  if v_uid is null then raise exception 'LOGIN_REQUIRED' using errcode = '42501'; end if;
  if p_user_id is distinct from v_uid then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  if p_code is null or btrim(p_code) = '' then raise exception 'CODE_REQUIRED'; end if;

  select * into v_studio from pivot_studios where upper(invite_code) = upper(btrim(p_code)) limit 1;
  if v_studio.id is null then raise exception 'STUDIO_NOT_FOUND'; end if;

  select * into v_profile from student_profiles
   where studio_id = v_studio.id and user_id = v_uid limit 1;
  if v_profile.id is not null then
    return jsonb_build_object('studio_id', v_studio.id, 'studio_name', v_studio.name,
      'student_profile_id', v_profile.id, 'matched', false, 'already', true, 'created', false);
  end if;

  -- 문자 인증을 거친 번호(auth.users.phone, 예: 821012345678)에서만 변형을 만든다
  select regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g') into v_auth_ph from auth.users where id = v_uid;
  if v_auth_ph <> '' then
    v_local := case
      when v_auth_ph like '82%' then
        case when substr(v_auth_ph, 3, 1) = '0' then substr(v_auth_ph, 3) else '0' || substr(v_auth_ph, 3) end
      when v_auth_ph like '0%' then v_auth_ph
      else '0' || v_auth_ph end;
    if v_local ~ '^010[0-9]{8}$' then
      v_phone := substr(v_local, 1, 3) || '-' || substr(v_local, 4, 4) || '-' || substr(v_local, 8);
      v_vars := array[v_local, v_phone, '82' || substr(v_local, 2), '+82' || substr(v_local, 2)];
    end if;
  end if;

  if array_length(v_vars, 1) > 0 then
    select * into v_profile from student_profiles
     where studio_id = v_studio.id and user_id is null and status = 'archived'
       and phone = any(v_vars)
     order by created_at asc limit 1;
  end if;

  if v_profile.id is not null then
    update student_profiles
       set user_id = v_uid, status = 'active', invite_code_used_at = now(), updated_at = now()
     where id = v_profile.id;
    return jsonb_build_object('studio_id', v_studio.id, 'studio_name', v_studio.name,
      'student_profile_id', v_profile.id, 'matched', true, 'already', false, 'created', false);
  end if;

  v_name := coalesce((select name from user_profiles where user_id = v_uid), '신규 회원');

  insert into student_profiles
    (teacher_id, user_id, name, phone, phone_consent_at, status, studio_id, invite_code_used_at, created_at, updated_at)
  values
    (v_studio.owner_id, v_uid, v_name, v_phone,
     case when v_phone is not null then now() else null end,
     'active', v_studio.id, now(), now(), now())
  returning * into v_profile;

  return jsonb_build_object('studio_id', v_studio.id, 'studio_name', v_studio.name,
    'student_profile_id', v_profile.id, 'matched', false, 'already', false, 'created', true);
end $$;
revoke execute on function public.join_studio_by_code(text, uuid, text[]) from public, anon;
grant execute on function public.join_studio_by_code(text, uuid, text[]) to authenticated;

-- 4) QR 출석: 내보낸 수련생만 막는다 (일시정지, 휴식 상태도 온 날은 출석)
create or replace function public.student_check_in(p_token text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_tok     public.studio_checkin_tokens%rowtype;
  v_student uuid;
  v_name    text;
  v_res     jsonb;
begin
  select * into v_tok from public.studio_checkin_tokens where token = p_token;
  if not found or v_tok.expires_at < now() then
    return jsonb_build_object('status', 'expired');
  end if;

  select sp.id into v_student from public.student_profiles sp
   where sp.studio_id = v_tok.studio_id and sp.user_id = auth.uid() and sp.status <> 'archived'
   limit 1;
  select name into v_name from public.pivot_studios where id = v_tok.studio_id;
  if v_student is null then
    return jsonb_build_object('status', 'not_member', 'studio_name', v_name);
  end if;

  v_res := public._record_studio_attendance(
    v_tok.studio_id, v_student, (now() at time zone 'Asia/Seoul')::date, v_tok.created_by, 'student_qr');
  return v_res || jsonb_build_object('studio_name', v_name);
end;
$$;
grant execute on function public.student_check_in(text) to authenticated;
grant execute on function public.student_check_in(text) to authenticated;
