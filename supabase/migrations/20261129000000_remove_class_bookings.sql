-- 예약(수업 신청/대기) 기능 제거.
-- 유지: 클래스/스케줄, 수련생 관리, 수업권, 출석(선생님 수동), 주간 결석 cron.
-- 제거: class_bookings 와 이를 쓰는 RPC/트리거, 예약 기반 자동 출석 cron,
--       예약 취소 마감 설정 컬럼.
--
-- 주의: 구버전 앱은 book_or_waitlist / class_day_stats / class_bookings 를 호출한다.
--       운영(main)에는 예약 UI 가 빠진 앱이 배포된 뒤 적용할 것.
-- CASCADE 를 쓰지 않는다 — 예상 못 한 의존 객체가 있으면 여기서 실패해야 한다.

-- 1. 예약 기반 자동 출석 cron (수업 시작 시 booked → present + 횟수 차감)
do $$
begin
  if exists (select 1 from cron.job where jobname = 'class-start-attendance') then
    perform cron.unschedule('class-start-attendance');
  end if;
end $$;

drop function if exists public.process_class_start_attendance();

-- 2. 예약 RPC
drop function if exists public.book_or_waitlist(uuid, uuid, date);
drop function if exists public.class_day_stats(uuid, date);

-- 3. 대기자 자동 승급 트리거 + 함수, 예약 테이블
drop trigger if exists class_bookings_promote_waitlist on public.class_bookings;
drop function if exists public.promote_waitlist_after_cancel();
drop table if exists public.class_bookings;

-- 4. 예약 취소 마감 설정
alter table public.pivot_studios drop column if exists cancel_cutoff_hours;
alter table public.teacher_profiles drop column if exists cancellation_hours_before;
