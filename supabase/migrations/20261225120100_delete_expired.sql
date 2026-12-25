-- Expired links stop working at once because every query checks expires_at. This removes their rows every hour.
create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'delete-expired-drills',
  '17 * * * *',
  $$delete from public.drills where expires_at <= now()$$
);
