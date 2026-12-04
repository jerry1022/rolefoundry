-- Infrastructure state only; no owner documents, prompts or long-lived provider credentials.
create table public.hosted_worker_dispatches (
 id uuid primary key default gen_random_uuid(),token_hash text not null unique check(token_hash ~ '^[0-9a-f]{64}$'),
 source text not null check(source in ('operator','cron')),cron_run_id bigint,
 request_id bigint,state text not null default 'queued' check(state in ('queued','running','completed','failed','expired')),
 requested_at timestamptz not null default clock_timestamp(),expires_at timestamptz not null,
 started_at timestamptz,finished_at timestamptz,lease_token uuid,batches integer,
 safe_error text check(safe_error in ('RF_UNAVAILABLE','RF_CANCELED','RF_TIMED_OUT')),
 check((source='cron')=(cron_run_id is not null))
);
create index hosted_worker_recent on public.hosted_worker_dispatches(requested_at desc);
create table public.hosted_worker_schedule (
 singleton boolean primary key default true check(singleton),enabled boolean not null default false,
 cron_job_id bigint,registered_at timestamptz
);
insert into public.hosted_worker_schedule(singleton) values(true);
alter table public.hosted_worker_dispatches enable row level security;
alter table public.hosted_worker_schedule enable row level security;
revoke all on public.hosted_worker_dispatches,public.hosted_worker_schedule from public,anon,authenticated,service_role;

-- Only the database operator / native cron can mint a short-lived, single-use trigger.
-- Dispatch records persist only its hash; pg_net queues the short-lived Authorization token.
create function public.hosted_worker_prepare(p_cron_run_id bigint default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_token text;v_id uuid;begin
 perform pg_advisory_xact_lock(hashtextextended('rolefoundry:hosted-worker',0));
 update public.hosted_worker_dispatches set state='expired',finished_at=clock_timestamp(),safe_error='RF_TIMED_OUT',lease_token=null
 where state in ('queued','running') and expires_at<=clock_timestamp();
 delete from public.hosted_worker_dispatches where requested_at<clock_timestamp()-interval '7 days' and state not in ('queued','running');
 if exists(select 1 from public.hosted_worker_dispatches where state='running') then return null;end if;
 v_token:=encode(extensions.gen_random_bytes(32),'hex');
 insert into public.hosted_worker_dispatches(token_hash,source,cron_run_id,expires_at)
 values(encode(extensions.digest(v_token,'sha256'),'hex'),case when p_cron_run_id is null then 'operator' else 'cron' end,p_cron_run_id,clock_timestamp()+interval '3 minutes') returning id into v_id;
 return jsonb_build_object('id',v_id,'token',v_token);
end $$;

create function public.hosted_worker_claim(p_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.hosted_worker_dispatches%rowtype;v_lease uuid;begin
 if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then return null;end if;
 perform pg_advisory_xact_lock(hashtextextended('rolefoundry:hosted-worker',0));
 select * into r from public.hosted_worker_dispatches where token_hash=p_hash for update;
 if not found or r.state<>'queued' or r.expires_at<=clock_timestamp() then return null;end if;
 update public.hosted_worker_dispatches set state='expired',finished_at=clock_timestamp(),safe_error='RF_TIMED_OUT',lease_token=null
 where state='running' and expires_at<=clock_timestamp();
 if exists(select 1 from public.hosted_worker_dispatches where state='running') then return jsonb_build_object('busy',true);end if;
 v_lease:=gen_random_uuid();
 update public.hosted_worker_dispatches set state='running',started_at=clock_timestamp(),expires_at=clock_timestamp()+interval '270 seconds',lease_token=v_lease where id=r.id;
 return jsonb_build_object('id',r.id,'leaseToken',v_lease);
end $$;

create function public.hosted_worker_finish(p_id uuid,p_lease uuid,p_failed boolean,p_batches integer) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_failed is null or p_batches is null or p_batches<0 or p_batches>100 then raise exception 'RF_INVALID_INPUT';end if;
 update public.hosted_worker_dispatches set state=case when p_failed then 'failed' else 'completed' end,finished_at=clock_timestamp(),lease_token=null,batches=p_batches,safe_error=case when p_failed then 'RF_UNAVAILABLE' else null end
 where id=p_id and lease_token=p_lease and state='running' and expires_at>clock_timestamp();
 return found;
end $$;

create function public.hosted_worker_status() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.identity_require_admin();begin
 return jsonb_build_object('checkedAt',clock_timestamp(),'enabled',(select enabled from public.hosted_worker_schedule where singleton),
 'lastAutomaticSuccess',(select max(finished_at) from public.hosted_worker_dispatches where source='cron' and state='completed'),
 'data',coalesce((select jsonb_agg(jsonb_build_object('id',id,'source',source,'cronRunId',cron_run_id,'requestId',request_id,'state',state,'requestedAt',requested_at,'startedAt',started_at,'finishedAt',finished_at,'batches',batches,'safeError',safe_error) order by requested_at desc) from (select * from public.hosted_worker_dispatches order by requested_at desc limit 20) r),'[]'::jsonb));
end $$;
revoke all on function public.hosted_worker_prepare(bigint),public.hosted_worker_claim(text),public.hosted_worker_finish(uuid,uuid,boolean,integer),public.hosted_worker_status() from public,anon,authenticated,service_role;
grant execute on function public.hosted_worker_claim(text),public.hosted_worker_finish(uuid,uuid,boolean,integer) to service_role;
grant execute on function public.hosted_worker_status() to authenticated;
