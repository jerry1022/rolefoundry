-- Operator-only, after the core migration and deployed pulse endpoint are verified.
-- Safe initial state: registering this job does NOT enable it.
begin;
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
create or replace function public.hosted_worker_send() returns bigint
language plpgsql security definer set search_path='' as $$
declare v_job bigint;v_run bigint;v_cap jsonb;v_request bigint;begin
 select cron_job_id into v_job from public.hosted_worker_schedule where singleton and enabled;
 if v_job is null then return null;end if;
 -- Native provenance is required, never supplied by an HTTP caller or operator.
 select runid into v_run from cron.job_run_details
 where jobid=v_job and job_pid=pg_backend_pid() and status='running'
 order by runid desc limit 1;
 if v_run is null then raise exception 'RF_NATIVE_SCHEDULE_REQUIRED';end if;
 v_cap:=public.hosted_worker_prepare(v_run);
 if v_cap is null then return null;end if;
 select net.http_post(
   url:='https://rolefoundry.vercel.app/api/v1/admin/operations/pulse/',
   headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(v_cap->>'token')),
   body:='{}'::jsonb,timeout_milliseconds:=250000
 ) into v_request;
 update public.hosted_worker_dispatches set request_id=v_request where id=(v_cap->>'id')::uuid;
 return v_request;
end $$;
revoke all on function public.hosted_worker_send() from public,anon,authenticated,service_role;
do $$declare v_job bigint;begin
 if exists(select 1 from public.hosted_worker_schedule where enabled) then raise exception 'RF_DISABLE_EXISTING_SCHEDULE_FIRST';end if;
 select cron.schedule('rolefoundry-durable-worker','*/5 * * * *','select public.hosted_worker_send()') into v_job;
 perform cron.alter_job(v_job,active:=false);
 update public.hosted_worker_schedule set cron_job_id=v_job,registered_at=clock_timestamp() where singleton;
end $$;
commit;
