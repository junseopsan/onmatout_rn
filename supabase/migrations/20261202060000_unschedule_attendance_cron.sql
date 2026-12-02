-- 출석 기능을 없앴으므로 출석용 예약 작업을 끈다 (함수는 남겨 둔다).
select cron.unschedule(jobname) from cron.job where jobname in ('weekly-absent-marking', 'class-start-attendance');
