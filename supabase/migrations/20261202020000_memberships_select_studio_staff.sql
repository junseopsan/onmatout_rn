-- 요가원 선생님(원장이 아닌)도 그 요가원 수련생의 수련권을 볼 수 있게 한다.
-- 출석 화면에서 남은 횟수를 보여 주려면 필요하다. 발급, 수정, 삭제는 지금처럼 원장만.
drop policy if exists memberships_select_studio_staff on public.memberships;
create policy memberships_select_studio_staff on public.memberships
  for select to authenticated
  using (exists (
    select 1 from public.student_profiles sp
     where sp.id = memberships.student_id
       and sp.studio_id is not null
       and public.is_studio_staff(sp.studio_id)
  ));
