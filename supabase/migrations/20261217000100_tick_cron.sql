-- Resolve the day on time even when nobody is online: every 5 minutes, ask the game API whether
-- the tick is due. The call is cheap when it is not. Replace the project URL for another project.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule(
  'oathbound-tick',
  '*/5 * * * *',
  $$ select net.http_post(
       url := 'https://yjnihxruekwfbwmamzna.supabase.co/functions/v1/game/tick',
       headers := '{"Content-Type": "application/json"}'::jsonb,
       body := '{}'::jsonb
     ) $$
);
