-- 출석하면 수련생의 수련 기록(practice_records)에 그날 기록을 자동으로 남긴다.
-- 같은 날 직접 쓴 기록이 이미 있으면 만들지 않고, 출석 취소 때 비어 있는 자동 기록은 같이 지운다.

alter table public.practice_records
  add column if not exists attendance_id uuid unique references public.attendance(id) on delete set null;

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
  v_user       uuid;
  v_studio_nm  text;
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

  -- 수련생 수련 기록에 자동으로 남긴다. 그날 직접 쓴 기록이 있으면 만들지 않는다(두 번 세지 않게)
  select user_id into v_user from public.student_profiles where id = p_student_id;
  if v_user is not null and not exists (
    select 1 from public.practice_records where user_id = v_user and practice_date = p_date
  ) then
    select name into v_studio_nm from public.pivot_studios where id = p_studio_id;
    insert into public.practice_records (user_id, practice_date, title, asanas, states, photos, memo, is_public, attendance_id)
    values (v_user, p_date, coalesce(v_studio_nm, '요가원') || ' 출석', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, null, false, v_row.id);
  end if;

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
  -- 출석으로 자동 생긴 수련 기록은 비어 있을 때만 같이 지운다. 수련생이 채웠으면 남기고 연결만 끊긴다
  delete from public.practice_records
   where attendance_id = v_row.id
     and asanas = '[]'::jsonb and photos = '[]'::jsonb and coalesce(btrim(memo), '') = '';
  delete from public.attendance where id = v_row.id;
  return jsonb_build_object('status', 'undone');
end;
$$;
grant execute on function public.teacher_undo_check_in(uuid, date) to authenticated;
