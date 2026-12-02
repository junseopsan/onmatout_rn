-- 수업 없이 요가원 단위로 출석한다.
-- - 선생님: 수련생을 눌러 출석 (teacher_check_in / teacher_undo_check_in)
-- - 수련생: 선생님 화면의 바뀌는 QR(30초마다 새로, 90초 유효)을 앱으로 찍어 출석 (student_check_in)
-- - 횟수권은 출석마다 1회 차감, 기간권은 기록만. 같은 요가원 하루 한 번.
-- 예전 앱(수업 기반 mark_attendance)이 깨지지 않도록 추가만 한다. 수업 테이블은 남겨 둔다.

-- 1) attendance: 요가원 기준 칼럼
alter table public.attendance
  add column if not exists studio_id uuid references public.pivot_studios(id) on delete cascade,
  add column if not exists membership_id uuid references public.memberships(id) on delete set null;

update public.attendance a
   set studio_id = c.studio_id
  from public.classes c
 where c.id = a.class_id and a.studio_id is null;

alter table public.attendance alter column class_id drop not null;

alter table public.attendance drop constraint if exists attendance_source_check;
alter table public.attendance add constraint attendance_source_check
  check (source in ('teacher_manual', 'student_cancel', 'system_auto', 'student_qr'));

-- 수업 없는 출석은 요가원, 수련생, 날짜당 하나
create unique index if not exists attendance_studio_day_uniq
  on public.attendance (studio_id, student_id, attendance_date) where class_id is null;
create index if not exists attendance_studio_date_idx on public.attendance (studio_id, attendance_date);

-- 요가원 스태프(원장, 선생님)는 자기 요가원 출석을 본다
drop policy if exists attendance_select_staff_or_self on public.attendance;
create policy attendance_select_staff_or_self on public.attendance for select to authenticated
using (
  teacher_id = auth.uid()
  or exists (select 1 from public.student_profiles sp where sp.id = attendance.student_id and sp.user_id = auth.uid())
  or exists (select 1 from public.classes c where c.id = attendance.class_id and c.studio_id is not null and public.is_studio_staff(c.studio_id))
  or (attendance.studio_id is not null and public.is_studio_staff(attendance.studio_id))
);

-- 2) 바뀌는 출석 QR 토큰 (직접 읽기 불가, RPC 로만 다룸)
create table if not exists public.studio_checkin_tokens (
  token      text primary key,
  studio_id  uuid not null references public.pivot_studios(id) on delete cascade,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists studio_checkin_tokens_studio_idx on public.studio_checkin_tokens (studio_id, expires_at);
alter table public.studio_checkin_tokens enable row level security;

-- 3) 출석 기록 공통 (내부용)
create or replace function public._record_studio_attendance(
  p_studio_id uuid, p_student_id uuid, p_date date, p_teacher_id uuid, p_source text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_existing   public.attendance%rowtype;
  v_membership public.memberships%rowtype;
  v_deduct     boolean := false;
  v_row        public.attendance%rowtype;
begin
  select * into v_existing from public.attendance
   where studio_id = p_studio_id and student_id = p_student_id and attendance_date = p_date and class_id is null;
  if found then
    return jsonb_build_object('status', 'already', 'attendance_id', v_existing.id);
  end if;

  -- 날짜에 쓸 수 있는 수련권: 횟수권 중 남은 횟수가 있는 것 우선, 없으면 기간권
  select * into v_membership from public.memberships
   where student_id = p_student_id and status = 'active'
     and start_date <= p_date and end_date >= p_date
     and (type <> 'count' or total_count is null or used_count < total_count)
   order by (type = 'count') desc, end_date asc
   limit 1;

  if v_membership.id is not null and v_membership.type = 'count' then
    update public.memberships set used_count = used_count + 1 where id = v_membership.id
    returning * into v_membership;
    v_deduct := true;
  end if;

  insert into public.attendance (teacher_id, student_id, class_id, studio_id, membership_id, attendance_date, status, source, deducted)
  values (p_teacher_id, p_student_id, null, p_studio_id, v_membership.id, p_date, 'present', p_source, v_deduct)
  returning * into v_row;

  return jsonb_build_object(
    'status', 'ok',
    'attendance_id', v_row.id,
    'deducted', v_deduct,
    'membership_type', v_membership.type,
    'membership_name', v_membership.plan_name,
    'total', v_membership.total_count,
    'remaining', case when v_membership.type = 'count' then v_membership.total_count - v_membership.used_count end,
    'end_date', v_membership.end_date
  );
end;
$$;
revoke execute on function public._record_studio_attendance(uuid, uuid, date, uuid, text) from public, anon, authenticated;

-- 4) 선생님 출석 / 출석 취소
create or replace function public.teacher_check_in(p_student_id uuid, p_date date default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_studio uuid;
begin
  select studio_id into v_studio from public.student_profiles where id = p_student_id;
  if v_studio is null then raise exception 'student not found' using errcode = 'P0002'; end if;
  if not public.is_studio_staff(v_studio) then raise exception 'not your studio' using errcode = '42501'; end if;
  return public._record_studio_attendance(
    v_studio, p_student_id, coalesce(p_date, (now() at time zone 'Asia/Seoul')::date), auth.uid(), 'teacher_manual');
end;
$$;

create or replace function public.teacher_undo_check_in(p_student_id uuid, p_date date default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_studio uuid;
  v_row    public.attendance%rowtype;
  v_date   date := coalesce(p_date, (now() at time zone 'Asia/Seoul')::date);
begin
  select studio_id into v_studio from public.student_profiles where id = p_student_id;
  if v_studio is null then raise exception 'student not found' using errcode = 'P0002'; end if;
  if not public.is_studio_staff(v_studio) then raise exception 'not your studio' using errcode = '42501'; end if;

  select * into v_row from public.attendance
   where studio_id = v_studio and student_id = p_student_id and attendance_date = v_date and class_id is null;
  if not found then return jsonb_build_object('status', 'none'); end if;

  if v_row.deducted and v_row.membership_id is not null then
    update public.memberships set used_count = greatest(0, used_count - 1) where id = v_row.membership_id;
  end if;
  delete from public.attendance where id = v_row.id;
  return jsonb_build_object('status', 'undone');
end;
$$;

-- 5) 바뀌는 출석 QR: 선생님 화면이 30초마다 새 토큰을 받는다 (90초 유효)
create or replace function public.issue_checkin_token(p_studio_id uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_token text := replace(gen_random_uuid()::text, '-', '');
  v_exp   timestamptz := now() + interval '90 seconds';
begin
  if not public.is_studio_staff(p_studio_id) then raise exception 'not your studio' using errcode = '42501'; end if;
  delete from public.studio_checkin_tokens where expires_at < now() - interval '1 hour';
  insert into public.studio_checkin_tokens (token, studio_id, created_by, expires_at)
  values (v_token, p_studio_id, auth.uid(), v_exp);
  return jsonb_build_object('token', v_token, 'expires_at', v_exp);
end;
$$;

-- 6) 수련생 QR 출석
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
   where sp.studio_id = v_tok.studio_id and sp.user_id = auth.uid() and sp.status = 'active'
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

grant execute on function public.teacher_check_in(uuid, date) to authenticated;
grant execute on function public.teacher_undo_check_in(uuid, date) to authenticated;
grant execute on function public.issue_checkin_token(uuid) to authenticated;
grant execute on function public.student_check_in(text) to authenticated;
