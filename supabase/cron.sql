-- Agendamento dos lembretes (executar UMA vez no SQL Editor do Supabase, após o deploy das funções).
-- Requer as extensões pg_cron e pg_net (Database → Extensions) e dois segredos no Vault:
--   select vault.create_secret('https://<PROJECT_REF>.supabase.co', 'project_url');
--   select vault.create_secret('<mesmo valor de CRON_SECRET configurado nas Edge Functions>', 'cron_secret');
select cron.schedule(
  'kyvor-send-notifications',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/send-notification',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{"action":"dispatch"}'::jsonb
  );
  $$
);
