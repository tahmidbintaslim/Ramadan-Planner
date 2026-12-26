-- Applied to production on 26 December 2026.
-- The reminder job calls the site at its real address instead of the old host. Same job name, so
-- this replaces the schedule of 011; the secret still comes from the vault at run time.
select cron.schedule(
  'push-dispatch-every-5-min',
  '*/5 * * * *',
  $$
  select net.http_get(
    url := 'https://ramadan.tahmid.space/api/push/dispatch',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret' limit 1)
    ),
    timeout_milliseconds := 30000
  );
  $$
);
