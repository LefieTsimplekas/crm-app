-- Enable only after deploying the function and setting the Vault secrets in docs/weekly-crm-email.md.
-- The Edge Function checks the Monday 09:00–09:59 window in Europe/Athens.
select cron.schedule('weekly-crm-email', '0,15,30,45 6-7 * * 1', $job$
  select net.http_post(
    url := rtrim(project.decrypted_secret, '/') || '/functions/v1/send-weekly-summary',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || token.decrypted_secret
    ),
    timeout_milliseconds := 30000
  )
  from vault.decrypted_secrets project
  cross join vault.decrypted_secrets token
  where project.name = 'weekly_crm_email_project_url'
    and token.name = 'weekly_crm_email_cron_secret';
$job$);
