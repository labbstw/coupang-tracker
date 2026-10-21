-- =============================================================================
-- On-time trigger for the daily sync (GitHub's own cron often starts hours late).
-- Supabase pg_cron calls GitHub's workflow_dispatch API at 07:10 and 19:10 Taiwan time.
--
-- One-time setup (only the repo owner can do this step):
--   1. Create a GitHub fine-grained token: repo labbstw/coupang-tracker only, permission
--      "Actions: Read and write".
--   2. In Supabase > SQL Editor run (paste the token in place of the placeholder):
--        select vault.create_secret('github_pat_...', 'github_dispatch_token', 'Triggers the daily sync workflow');
--      To replace an expired token later:
--        select vault.update_secret(id, 'github_pat_NEW...') from vault.secrets where name = 'github_dispatch_token';
--
-- This file is idempotent; re-run it to change the schedule.
-- =============================================================================

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- Not in "public": PostgREST exposes public functions as RPC endpoints.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.trigger_daily_sync()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_token text;
    v_request_id bigint;
begin
    select decrypted_secret into v_token
    from vault.decrypted_secrets
    where name = 'github_dispatch_token';

    if v_token is null then
        raise exception 'Vault secret "github_dispatch_token" is missing (see supabase/cron.sql)';
    end if;

    select net.http_post(
        url     := 'https://api.github.com/repos/labbstw/coupang-tracker/actions/workflows/daily_scrape.yml/dispatches',
        headers := jsonb_build_object(
                       'Authorization',        'Bearer ' || v_token,
                       'Accept',               'application/vnd.github+json',
                       'X-GitHub-Api-Version', '2022-11-28',
                       'User-Agent',           'coupang-quest-cron',
                       'Content-Type',         'application/json'),
        body    := jsonb_build_object('ref', 'master')
    ) into v_request_id;

    return v_request_id;  -- GitHub answers 204; see net._http_response for the status
end;
$$;

revoke all on function private.trigger_daily_sync() from public, anon, authenticated;

-- pg_cron runs in UTC: 23:10 UTC = 07:10 Taiwan, 11:10 UTC = 19:10 Taiwan.
select cron.unschedule('daily-sync-0700-tw') from cron.job where jobname = 'daily-sync-0700-tw';
select cron.unschedule('daily-sync-1900-tw') from cron.job where jobname = 'daily-sync-1900-tw';
select cron.schedule('daily-sync-0710-tw', '10 23 * * *', 'select private.trigger_daily_sync()');
select cron.schedule('daily-sync-1910-tw', '10 11 * * *', 'select private.trigger_daily_sync()');
