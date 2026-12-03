-- 요가톡 점검에서 나온 문제 수정 (권한과 일관성)

-- 1) 1:1 대화의 선생님 쪽은 "그 수련생 요가원의 원장 또는 활성 선생님"이어야 한다.
--    요가원에서 해제된 선생님은 더 이상 대화를 보거나 쓸 수 없다.
create or replace function public.is_thread_teacher(p_teacher_id uuid, p_student_id uuid)
returns boolean language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select p_teacher_id = auth.uid() and exists (
    select 1 from student_profiles sp
     where sp.id = p_student_id and (sp.studio_id is null or is_studio_staff(sp.studio_id))
  );
$$;

create or replace function public.can_access_thread(p_thread_id uuid)
returns boolean language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select exists (
    select 1 from yoga_talk_threads t
      join student_profiles sp on sp.id = t.student_id
     where t.id = p_thread_id
       and (is_thread_teacher(t.teacher_id, t.student_id) or sp.user_id = auth.uid())
  );
$$;

drop policy if exists yoga_talk_threads_select_party on public.yoga_talk_threads;
create policy yoga_talk_threads_select_party on public.yoga_talk_threads for select
  using (is_thread_teacher(teacher_id, student_id) or is_my_student_profile(student_id));

drop policy if exists yoga_talk_threads_update_party on public.yoga_talk_threads;
create policy yoga_talk_threads_update_party on public.yoga_talk_threads for update
  using (is_thread_teacher(teacher_id, student_id) or is_my_student_profile(student_id))
  with check (is_thread_teacher(teacher_id, student_id) or is_my_student_profile(student_id));

drop policy if exists yoga_talk_threads_delete_teacher on public.yoga_talk_threads;
create policy yoga_talk_threads_delete_teacher on public.yoga_talk_threads for delete
  using (is_thread_teacher(teacher_id, student_id));

-- 2) 대화를 만들 때 상대를 확인한다.
--    선생님: 그 수련생 요가원의 스태프여야 한다.
--    수련생: 상대(teacher_id)가 내 요가원의 원장이거나 활성 선생님이어야 한다.
drop policy if exists yoga_talk_threads_insert_teacher on public.yoga_talk_threads;
create policy yoga_talk_threads_insert_teacher on public.yoga_talk_threads for insert
  with check (is_thread_teacher(teacher_id, student_id));

create or replace function public.is_teacher_of_my_profile(p_teacher_id uuid, p_student_id uuid)
returns boolean language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select exists (
    select 1 from student_profiles sp
     where sp.id = p_student_id and sp.user_id = auth.uid()
       and (
         exists (select 1 from pivot_studios ps where ps.id = sp.studio_id and ps.owner_id = p_teacher_id)
         or exists (select 1 from studio_teachers st
                     where st.studio_id = sp.studio_id and st.teacher_id = p_teacher_id and st.status = 'active')
         or (sp.studio_id is null and sp.teacher_id = p_teacher_id)
       )
  );
$$;

drop policy if exists yoga_talk_threads_insert_student on public.yoga_talk_threads;
create policy yoga_talk_threads_insert_student on public.yoga_talk_threads for insert
  with check (is_teacher_of_my_profile(teacher_id, student_id));

-- 3) 보낸 쪽(sender_type)은 앱이 아니라 서버가 정한다. 푸시를 받을 사람이 여기서 정해지기 때문이다.
create or replace function public.set_yoga_talk_sender_type()
returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare v_teacher uuid;
begin
  if auth.uid() is null then return new; end if;
  select teacher_id into v_teacher from yoga_talk_threads where id = new.thread_id;
  new.sender_type := case when v_teacher = auth.uid() then 'teacher' else 'student' end;
  return new;
end $$;
drop trigger if exists trg_yoga_talk_sender_type on public.yoga_talk_messages;
create trigger trg_yoga_talk_sender_type before insert on public.yoga_talk_messages
  for each row execute function public.set_yoga_talk_sender_type();

-- 4) 같은 두 사람의 기본 대화는 하나만
create unique index if not exists yoga_talk_threads_default_pair_uniq
  on public.yoga_talk_threads (teacher_id, student_id) where is_default;

-- 5) 대화방: 그룹방에 초대된 스태프(원장, 선생님)는 선생님 자격으로 말한다.
create or replace function public.is_room_teacher(p_room_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.chat_rooms r
     where r.id = p_room_id
       and (
         (r.scope = 'studio' and public.is_studio_teacher(r.studio_id))
         or exists (select 1 from public.chat_room_members m
                     where m.room_id = r.id and m.user_id = auth.uid()
                       and (m.role = 'teacher' or public.is_studio_teacher(r.studio_id)))
       )
  );
$$;

-- 6) 대화방 접근: 참여 기록만으로는 부족하고, 지금도 그 요가원 사람이어야 한다.
--    (요가원 전체방을 한 번 열면 참여 기록이 생기는데, 내보낸 뒤에도 그 기록으로 계속 볼 수 있었다)
create or replace function public.is_room_member(p_room_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.chat_rooms r
     where r.id = p_room_id
       and (
         (r.scope = 'studio' and public.is_studio_member(r.studio_id))
         or (r.scope = 'group'
             and exists (select 1 from public.chat_room_members m
                          where m.room_id = r.id and m.user_id = auth.uid())
             and (public.is_studio_teacher(r.studio_id)
                  or exists (select 1 from public.student_profiles sp
                              where sp.studio_id = r.studio_id and sp.user_id = auth.uid()
                                and sp.status <> 'archived')))
       )
  );
$$;

-- 7) 대화방 메시지의 보낸 쪽(sender_role)도 서버가 정한다.
create or replace function public.set_chat_sender_role()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then return new; end if;
  new.sender_role := case when public.is_room_teacher(new.room_id) then 'teacher' else 'student' end;
  return new;
end $$;
drop trigger if exists trg_chat_sender_role on public.chat_messages;
create trigger trg_chat_sender_role before insert on public.chat_messages
  for each row execute function public.set_chat_sender_role();

-- 8) 수련생 정보를 저장할 때마다 그룹방에서 빠지던 문제:
--    상태, 연결 계정, 요가원이 실제로 바뀌었을 때만 정리하고, 휴식 중(paused)은 요가원 사람으로 본다.
create or replace function public.cleanup_group_chat_on_studio_leave()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  v_studio uuid;
  v_user uuid;
begin
  if TG_TABLE_NAME = 'student_profiles' then
    if TG_OP = 'UPDATE'
       and OLD.status is not distinct from NEW.status
       and OLD.user_id is not distinct from NEW.user_id
       and OLD.studio_id is not distinct from NEW.studio_id then
      return null;
    end if;
    v_studio := OLD.studio_id;
    v_user := OLD.user_id;
  else
    v_studio := OLD.studio_id;
    v_user := OLD.teacher_id;
  end if;

  if v_user is null or v_studio is null then
    return null;
  end if;

  if exists (select 1 from public.pivot_studios s where s.id = v_studio and s.owner_id = v_user)
     or exists (select 1 from public.studio_teachers st
                 where st.studio_id = v_studio and st.teacher_id = v_user and st.status = 'active')
     or exists (select 1 from public.student_profiles sp
                 where sp.studio_id = v_studio and sp.user_id = v_user and sp.status <> 'archived')
  then
    return null;
  end if;

  delete from public.chat_room_members m
   using public.chat_rooms r
   where m.room_id = r.id
     and r.studio_id = v_studio
     and r.scope = 'group'
     and m.user_id = v_user;

  return null;
end $$;
