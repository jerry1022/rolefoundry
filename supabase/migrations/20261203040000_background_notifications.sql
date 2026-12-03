-- Opt-in, private digests. SMTP acceptance is not proof of inbox delivery.
create table public.notification_preferences (
 user_id uuid primary key references public.profiles(user_id) on delete cascade,
 revision bigint not null default 1, enabled boolean not null default false,
 locale text not null default 'en' check(locale in ('en','zh-TW','ja')),
 followups boolean not null default true, job_changes boolean not null default true,
 new_jobs boolean not null default false, enabled_at timestamptz not null default clock_timestamp(),
 next_digest_at timestamptz not null default clock_timestamp()
);
create table public.notification_events (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(user_id) on delete cascade,
 kind text not null check(kind in ('followup','job-change','new-job')),
 subject_id uuid not null, version_key text not null,
 created_at timestamptz not null default clock_timestamp(),
 unique(user_id,kind,subject_id,version_key)
);
create table public.notification_deliveries (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(user_id) on delete cascade,
 event_ids uuid[] not null, locale text not null,
 state text not null default 'queued' check(state in ('queued','claimed','sending','accepted','unknown','canceled','failed')),
 token uuid, lease_until timestamptz, attempts integer not null default 0,
 ready_at timestamptz not null default clock_timestamp(),
 created_at timestamptz not null default clock_timestamp(), attempted_at timestamptz,
 settled_at timestamptz
);
create unique index notification_one_pending_owner on public.notification_deliveries(user_id) where state in ('queued','claimed','sending');
create index notification_ready on public.notification_deliveries(ready_at) where state='queued';
alter table public.notification_preferences enable row level security;
alter table public.notification_events enable row level security;
alter table public.notification_deliveries enable row level security;
revoke all on public.notification_preferences,public.notification_events,public.notification_deliveries from public,anon,authenticated;
grant all on public.notification_preferences,public.notification_events,public.notification_deliveries to service_role;

create function public.notification_read() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.identity_require_user();p public.notification_preferences%rowtype;h jsonb;
begin
 select * into p from public.notification_preferences where user_id=u;
 select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'state',d.state,'createdAt',d.created_at,'settledAt',d.settled_at) order by d.created_at desc),'[]') into h
 from (select * from public.notification_deliveries where user_id=u order by created_at desc limit 10) d;
 return jsonb_build_object('revision',coalesce(p.revision,0),'enabled',coalesce(p.enabled,false),'locale',coalesce(p.locale,'en'),
 'followups',coalesce(p.followups,true),'jobChanges',coalesce(p.job_changes,true),'newJobs',coalesce(p.new_jobs,false),'history',h);
end $$;
create function public.notification_save(p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.identity_require_user();p public.notification_preferences%rowtype;
begin
 if not public.application_keys(p_data,array['expectedRevision','enabled','locale','followups','jobChanges','newJobs'])
 or jsonb_typeof(p_data->'expectedRevision') is distinct from 'number' or (p_data->>'expectedRevision') !~ '^[0-9]{1,15}$'
 or jsonb_typeof(p_data->'enabled') is distinct from 'boolean' or jsonb_typeof(p_data->'followups') is distinct from 'boolean'
 or jsonb_typeof(p_data->'jobChanges') is distinct from 'boolean' or jsonb_typeof(p_data->'newJobs') is distinct from 'boolean'
 or coalesce(p_data->>'locale','') not in ('en','zh-TW','ja') then raise exception 'RF_INVALID_INPUT';end if;
 perform pg_advisory_xact_lock(hashtextextended('identity:'||u::text,0));perform public.identity_require_user();
 select * into p from public.notification_preferences where user_id=u for update;
 if coalesce(p.revision,0)<>(p_data->>'expectedRevision')::bigint then raise exception 'RF_CONFLICT';end if;
 insert into public.notification_preferences(user_id,enabled,locale,followups,job_changes,new_jobs)
 values(u,(p_data->>'enabled')::boolean,p_data->>'locale',(p_data->>'followups')::boolean,(p_data->>'jobChanges')::boolean,(p_data->>'newJobs')::boolean)
 on conflict(user_id) do update set revision=notification_preferences.revision+1,enabled=excluded.enabled,locale=excluded.locale,
 followups=excluded.followups,job_changes=excluded.job_changes,new_jobs=excluded.new_jobs,
 enabled_at=case when (not notification_preferences.enabled and excluded.enabled) or (not notification_preferences.new_jobs and excluded.new_jobs) then clock_timestamp() else notification_preferences.enabled_at end;
 -- Preference edits cancel unsent snapshots; a worker must revalidate before SMTP.
 update public.notification_deliveries set state='canceled',settled_at=clock_timestamp() where user_id=u and state in ('queued','claimed');
 return public.notification_read();
end $$;

-- Domain-owned validity contract: never expose event text, job titles or private notes to SMTP.
create function public.notification_event_current(e public.notification_events) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.notification_preferences p where p.user_id=e.user_id and p.enabled and public.identity_is_active(p.user_id) and
 case e.kind
 when 'followup' then p.followups and exists(select 1 from public.follow_up_tasks f join public.applications a on a.id=f.application_id
 where f.id=e.subject_id and a.user_id=e.user_id and a.stage<>'Closed' and not f.completed and f.due_at::text=e.version_key
 and f.due_at between now()-interval '7 days' and now()+interval '24 hours')
 when 'job-change' then p.job_changes and exists(select 1 from public.applications a join public.jobs j on j.id=a.job_id
 join public.job_versions v on v.job_id=j.id and v.version=j.current_version
 where a.id=e.subject_id and a.user_id=e.user_id and a.stage<>'Closed' and v.id::text=e.version_key
 and a.job_snapshot->>'jobVersionId'<>v.id::text and public.catalog_job_visible(j.id))
 when 'new-job' then p.new_jobs and exists(select 1 from public.jobs j where j.id=e.subject_id and j.published_at::text=e.version_key
 and j.published_at>=p.enabled_at and j.published_at>=now()-interval '7 days' and public.catalog_job_visible(j.id)
 and exists(select 1 from public.job_sources l join public.sources s on s.id=l.source_id where l.job_id=j.id and not s.is_demo))
 else false end)
$$;
create function public.notification_prepare() returns integer language plpgsql security definer set search_path='' as $$
declare p public.notification_preferences%rowtype;ids uuid[];n integer:=0;
begin
 -- Sending with an expired lease is ambiguous: never automatically send it again.
 update public.notification_deliveries set state='unknown',settled_at=clock_timestamp() where state='sending' and lease_until<clock_timestamp();
 update public.notification_deliveries set state='queued',token=null,lease_until=null where state='claimed' and lease_until<clock_timestamp();
 for p in select * from public.notification_preferences where enabled and next_digest_at<=clock_timestamp()
 and public.identity_is_active(user_id) order by next_digest_at,user_id limit 50 for update skip locked loop
  if exists(select 1 from public.notification_deliveries where user_id=p.user_id and state in ('queued','claimed','sending')) then continue;end if;
  insert into public.notification_events(user_id,kind,subject_id,version_key)
  select p.user_id,'followup',f.id,f.due_at::text from public.follow_up_tasks f join public.applications a on a.id=f.application_id
  where p.followups and a.user_id=p.user_id and a.stage<>'Closed' and not f.completed
  and f.due_at between clock_timestamp()-interval '7 days' and clock_timestamp()+interval '24 hours'
  and not exists(select 1 from public.notification_events e where e.user_id=p.user_id and e.kind='followup' and e.subject_id=f.id and e.version_key=f.due_at::text)
  order by f.due_at,f.id limit 100 on conflict do nothing;
  insert into public.notification_events(user_id,kind,subject_id,version_key)
  select p.user_id,'job-change',a.id,v.id::text from public.applications a join public.jobs j on j.id=a.job_id
  join public.job_versions v on v.job_id=j.id and v.version=j.current_version
  where p.job_changes and a.user_id=p.user_id and a.stage<>'Closed' and a.job_snapshot->>'jobVersionId'<>v.id::text and public.catalog_job_visible(j.id)
  and not exists(select 1 from public.notification_events e where e.user_id=p.user_id and e.kind='job-change' and e.subject_id=a.id and e.version_key=v.id::text)
  order by a.id limit 100 on conflict do nothing;
  insert into public.notification_events(user_id,kind,subject_id,version_key)
  select p.user_id,'new-job',j.id,j.published_at::text from public.jobs j
  where p.new_jobs and j.published_at>=p.enabled_at and j.published_at>=clock_timestamp()-interval '7 days' and public.catalog_job_visible(j.id)
  and exists(select 1 from public.job_sources l join public.sources s on s.id=l.source_id where l.job_id=j.id and not s.is_demo)
  and not exists(select 1 from public.notification_events e where e.user_id=p.user_id and e.kind='new-job' and e.subject_id=j.id and e.version_key=j.published_at::text)
  order by j.published_at,j.id limit 100 on conflict do nothing;
  select array_agg(x.id) into ids from (select e.id from public.notification_events e where e.user_id=p.user_id and public.notification_event_current(e)
   and not exists(select 1 from public.notification_deliveries d where d.user_id=p.user_id and e.id=any(d.event_ids) and d.state<>'canceled')
   order by e.created_at,e.id limit 100) x;
  if coalesce(cardinality(ids),0)>0 then
   insert into public.notification_deliveries(user_id,event_ids,locale) values(p.user_id,ids,p.locale);n:=n+1;
  end if;
  update public.notification_preferences set next_digest_at=clock_timestamp()+interval '1 hour' where user_id=p.user_id;
 end loop;return n;
end $$;
create function public.notification_claim() returns jsonb language plpgsql security definer set search_path='' as $$
declare d public.notification_deliveries%rowtype;t uuid:=gen_random_uuid();
begin
 select * into d from public.notification_deliveries where state='queued' and ready_at<=clock_timestamp() order by ready_at,id limit 1 for update skip locked;
 if not found then return null;end if;
 update public.notification_deliveries set state='claimed',token=t,lease_until=clock_timestamp()+interval '2 minutes' where id=d.id;
 return jsonb_build_object('id',d.id,'token',t);
end $$;
create function public.notification_begin(p_id uuid,p_token uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare d public.notification_deliveries%rowtype;email text;counts jsonb;ids uuid[];owner_id uuid;
begin
 select user_id into owner_id from public.notification_deliveries where id=p_id;
 if owner_id is null then return null;end if;
 perform pg_advisory_xact_lock(hashtextextended('identity:'||owner_id::text,0));
 select * into d from public.notification_deliveries where id=p_id and state='claimed' and token=p_token and lease_until>clock_timestamp() for update;
 if not found then return null;end if;
 select u.email into email from auth.users u join public.profiles p on p.user_id=u.id
 join public.notification_preferences pref on pref.user_id=u.id
 where u.id=d.user_id and u.email_confirmed_at is not null and p.status='active' and pref.enabled;
 select array_agg(e.id),jsonb_build_object('followups',count(*) filter(where e.kind='followup'),
 'jobChanges',count(*) filter(where e.kind='job-change'),'newJobs',count(*) filter(where e.kind='new-job')) into ids,counts
 from public.notification_events e where e.id=any(d.event_ids) and public.notification_event_current(e);
 if email is null or coalesce(cardinality(ids),0)=0 then
  update public.notification_deliveries set state='canceled',settled_at=clock_timestamp() where id=d.id;return null;
 end if;
 -- Shared daily SMTP cap leaves room for authentication on the free plan.
 perform pg_advisory_xact_lock(hashtextextended('notifications:daily-budget',0));
 if (select count(*) from public.notification_deliveries where attempted_at>=date_trunc('day',clock_timestamp()) and state in ('sending','accepted','unknown'))>=200 then
  update public.notification_deliveries set state='queued',token=null,ready_at=date_trunc('day',clock_timestamp())+interval '1 day' where id=d.id;return null;
 end if;
 update public.notification_deliveries set state='sending',attempts=attempts+1,attempted_at=clock_timestamp(),event_ids=ids,lease_until=clock_timestamp()+interval '2 minutes' where id=d.id;
 return jsonb_build_object('id',d.id,'email',email,'locale',d.locale,'counts',counts);
end $$;
create function public.notification_settle(p_id uuid,p_token uuid,p_outcome text) returns boolean language plpgsql security definer set search_path='' as $$
declare d public.notification_deliveries%rowtype;
begin
 if p_outcome not in ('accepted','unknown','retry','failed') or p_outcome is null then raise exception 'RF_INVALID_INPUT';end if;
 select * into d from public.notification_deliveries where id=p_id and token=p_token and state='sending' for update;
 if not found then return false;end if;
 update public.notification_deliveries set state=case when p_outcome='retry' and attempts<3 then 'queued' when p_outcome='retry' then 'failed' else p_outcome end,
 ready_at=clock_timestamp()+interval '15 minutes',settled_at=case when p_outcome='retry' and attempts<3 then null else clock_timestamp() end,
 token=null,lease_until=null where id=d.id;
 if p_outcome in ('accepted','unknown') then
  update public.notification_preferences set next_digest_at=clock_timestamp()+interval '24 hours' where user_id=d.user_id;
 end if;
 return true;
end $$;

alter function public.account_export_snapshot(uuid) rename to account_export_snapshot_before_notifications;
create function public.account_export_snapshot(u uuid) returns jsonb language sql security definer set search_path='' as $$
 select public.account_export_snapshot_before_notifications(u)||jsonb_build_object('notifications',jsonb_build_object(
 'preferences',(select to_jsonb(p)-'user_id' from public.notification_preferences p where user_id=u),
 'events',coalesce((select jsonb_agg(to_jsonb(e)-'user_id') from public.notification_events e where user_id=u),'[]'),
 'deliveries',coalesce((select jsonb_agg(to_jsonb(d)-'user_id'-'token') from public.notification_deliveries d where user_id=u),'[]')))
$$;
revoke all on function public.notification_read(),public.notification_save(jsonb),public.notification_event_current(public.notification_events),public.notification_prepare(),public.notification_claim(),public.notification_begin(uuid,uuid),public.notification_settle(uuid,uuid,text),public.account_export_snapshot(uuid),public.account_export_snapshot_before_notifications(uuid) from public,anon,authenticated;
grant execute on function public.notification_read(),public.notification_save(jsonb) to authenticated;
grant execute on function public.notification_event_current(public.notification_events),public.notification_prepare(),public.notification_claim(),public.notification_begin(uuid,uuid),public.notification_settle(uuid,uuid,text),public.account_export_snapshot(uuid),public.account_export_snapshot_before_notifications(uuid) to service_role;
