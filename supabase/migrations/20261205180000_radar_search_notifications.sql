-- Private, opt-in saved-search alerts in the existing daily digest.
alter table public.notification_preferences
  add column radar_subscriptions jsonb not null default '{}'::jsonb
    check (jsonb_typeof(radar_subscriptions) = 'object'),
  add column radar_scanned_at timestamptz;
alter table public.notification_events
  drop constraint notification_events_kind_check,
  add constraint notification_events_kind_check check (kind in ('followup','job-change','new-job','radar-match')),
  add column radar_proof jsonb;

create function public.notification_read_v2() returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  u uuid := public.identity_require_user();
  p public.notification_preferences%rowtype;
  h jsonb;
  options jsonb;
  selected jsonb;
begin
  select * into p from public.notification_preferences where user_id=u;
  select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'state',d.state,
    'createdAt',d.created_at,'settledAt',d.settled_at) order by d.created_at desc),'[]') into h
  from (select * from public.notification_deliveries where user_id=u order by created_at desc limit 10) d;
  select coalesce(jsonb_agg(jsonb_build_object('id',s->>'id','name',s->>'name') order by n),'[]'),
    coalesce(jsonb_agg(s->>'id' order by n) filter(where p.radar_subscriptions ? (s->>'id')),'[]')
  into options, selected
  from public.job_radar_preferences r
  cross join lateral jsonb_array_elements(r.saved_searches) with ordinality as searches(s,n)
  where r.user_id=u;
  return jsonb_build_object('revision',coalesce(p.revision,0),'enabled',coalesce(p.enabled,false),
    'locale',coalesce(p.locale,'en'),'followups',coalesce(p.followups,true),
    'jobChanges',coalesce(p.job_changes,true),'newJobs',coalesce(p.new_jobs,false),
    'radarSearchIds',selected,'radarSearchOptions',options,'history',h);
end $$;

create function public.notification_save_v2(p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  u uuid := public.identity_require_user();
  p public.notification_preferences%rowtype;
  subscriptions jsonb;
  ids jsonb := p_data->'radarSearchIds';
  new_jobs boolean;
  enabled boolean;
  changed_at timestamptz;
begin
  if not public.application_keys(p_data,
       array['expectedRevision','enabled','locale','followups','jobChanges','newJobs']
       || case when p_data?'radarSearchIds' then array['radarSearchIds'] else array[]::text[] end)
    or jsonb_typeof(p_data->'expectedRevision') is distinct from 'number'
    or (p_data->>'expectedRevision') !~ '^[0-9]{1,15}$'
    or jsonb_typeof(p_data->'enabled') is distinct from 'boolean'
    or jsonb_typeof(p_data->'followups') is distinct from 'boolean'
    or jsonb_typeof(p_data->'jobChanges') is distinct from 'boolean'
    or jsonb_typeof(p_data->'newJobs') is distinct from 'boolean'
    or coalesce(p_data->>'locale','') not in ('en','zh-TW','ja') then
    raise exception 'RF_INVALID_INPUT';
  end if;
  if ids is not null then
    if jsonb_typeof(ids) <> 'array' then raise exception 'RF_INVALID_INPUT'; end if;
    if jsonb_array_length(ids)>8
      or exists(select 1 from jsonb_array_elements(ids) x where
        jsonb_typeof(x)<>'string' or x#>>'{}' !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$')
      or (select count(*)<>count(distinct x) from jsonb_array_elements(ids) x) then
      raise exception 'RF_INVALID_INPUT';
    end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('identity:'||u::text,0));
  perform public.identity_require_user();
  select * into p from public.notification_preferences where user_id=u for update;
  if coalesce(p.revision,0)<>(p_data->>'expectedRevision')::bigint then raise exception 'RF_CONFLICT';end if;
  new_jobs := (p_data->>'newJobs')::boolean;
  enabled := (p_data->>'enabled')::boolean;
  changed_at := clock_timestamp();
  if ids is null then
    -- Older clients preserve subscriptions, unless explicitly selecting the general job notice.
    subscriptions := case when new_jobs then '{}'::jsonb else coalesce(p.radar_subscriptions,'{}') end;
    if enabled and not coalesce(p.enabled,false) then
      select coalesce(jsonb_object_agg(key,to_jsonb(changed_at)),'{}') into subscriptions
      from jsonb_object_keys(subscriptions) as s(key);
    end if;
  else
    if new_jobs and jsonb_array_length(ids)>0 then raise exception 'RF_INVALID_INPUT';end if;
    if exists(select 1 from jsonb_array_elements_text(ids) x(id) where not exists(
      select 1 from public.job_radar_preferences r cross join lateral jsonb_array_elements(r.saved_searches) s
      where r.user_id=u and s->>'id'=x.id
    )) then raise exception 'RF_INVALID_INPUT';end if;
    select coalesce(jsonb_object_agg(x.id,case
      when enabled and not coalesce(p.enabled,false) then to_jsonb(changed_at)
      else coalesce(p.radar_subscriptions->x.id,to_jsonb(changed_at)) end),'{}')
    into subscriptions from jsonb_array_elements_text(ids) x(id);
  end if;
  insert into public.notification_preferences(user_id,enabled,locale,followups,job_changes,new_jobs,radar_subscriptions)
  values(u,enabled,p_data->>'locale',(p_data->>'followups')::boolean,
    (p_data->>'jobChanges')::boolean,new_jobs,subscriptions)
  on conflict(user_id) do update set revision=notification_preferences.revision+1,
    enabled=excluded.enabled,locale=excluded.locale,followups=excluded.followups,
    job_changes=excluded.job_changes,new_jobs=excluded.new_jobs,radar_subscriptions=excluded.radar_subscriptions,
    enabled_at=case when (not notification_preferences.enabled and excluded.enabled)
      or (not notification_preferences.new_jobs and excluded.new_jobs) then changed_at else notification_preferences.enabled_at end,
    radar_scanned_at=case when notification_preferences.radar_subscriptions is distinct from excluded.radar_subscriptions
      then null else notification_preferences.radar_scanned_at end;
  update public.notification_deliveries set state='canceled',settled_at=clock_timestamp()
    where user_id=u and state in ('queued','claimed');
  perform public.account_export_invalidate(u);
  return public.notification_read_v2();
end $$;

-- Keep the deployed application's strict response contract during the rollout.
create or replace function public.notification_save(p_data jsonb) returns jsonb
language sql security invoker set search_path='' as $$
  select public.notification_save_v2(p_data) - array['radarSearchIds','radarSearchOptions']
$$;
revoke all on function public.notification_read_v2(),public.notification_save_v2(jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.notification_read_v2(),public.notification_save_v2(jsonb)
  to authenticated;

-- Owner-scoped, still-enabled searches. Hashes bind the exact rules evaluated by the worker.
create function public.notification_live_radar_searches(u uuid, subscriptions jsonb)
returns table(search_id text, since_value jsonb, preferences jsonb, fingerprint text)
language sql stable security definer set search_path='' as $$
  select s->>'id', subscriptions->(s->>'id'), s->'preferences', md5((s->'preferences')::text)
  from public.job_radar_preferences r cross join lateral jsonb_array_elements(r.saved_searches) s
  where r.user_id=u and subscriptions ? (s->>'id')
$$;

create function public.notification_radar_snapshot(p_limit integer default 12) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare owners jsonb; jobs jsonb; earliest timestamptz;
begin
  if p_limit is null or p_limit not between 1 and 12 then raise exception 'RF_INVALID_INPUT';end if;
  with due as materialized (
    select p.user_id,p.revision,p.radar_subscriptions from public.notification_preferences p
    where p.enabled and p.radar_subscriptions<>'{}'::jsonb and p.next_digest_at<=now()
      and (p.radar_scanned_at is null or p.radar_scanned_at<p.next_digest_at)
      and public.identity_is_active(p.user_id)
      and exists(select 1 from public.notification_live_radar_searches(p.user_id,p.radar_subscriptions))
      and not exists(select 1 from public.notification_deliveries d where d.user_id=p.user_id and d.state in ('queued','claimed','sending'))
    order by p.next_digest_at,p.user_id limit p_limit
  ), searches as (
    select d.user_id,d.revision,min((s.since_value#>>'{}')::timestamptz) first_enabled,
      jsonb_agg(jsonb_build_object('id',s.search_id,'since',s.since_value,
        'preferences',s.preferences,'fingerprint',s.fingerprint) order by s.search_id) terms
    from due d cross join lateral public.notification_live_radar_searches(d.user_id,d.radar_subscriptions) s
    group by d.user_id,d.revision
  ) select coalesce(jsonb_agg(jsonb_build_object('ownerId',s.user_id,'revision',s.revision,'searches',s.terms,
       'seen',coalesce((select jsonb_agg(distinct e.subject_id) from public.notification_events e
         join public.notification_deliveries d on d.user_id=e.user_id and e.id=any(d.event_ids)
         join public.jobs j on j.id=e.subject_id and j.published_at::text=e.version_key
         where e.user_id=s.user_id and e.kind in ('radar-match','new-job') and d.state<>'canceled'
           and j.published_at>=now()-interval '7 days'),'[]'))
       order by s.user_id),'[]'), min(s.first_enabled) into owners,earliest from searches s;
  if earliest is null then return jsonb_build_object('owners',owners,'jobs','[]'::jsonb,'at',now());end if;
  select coalesce(jsonb_agg(jsonb_build_object('job',public.catalog_job_json(j.id),
    'key',j.published_at::text) order by j.published_at desc,j.id),'[]') into jobs
  from (
    select id,published_at from public.jobs j where j.published_at>=greatest(earliest,now()-interval '7 days')
      and j.published_at<=now() and public.catalog_job_visible(j.id)
      and exists(select 1 from public.job_sources l join public.sources s on s.id=l.source_id
        where l.job_id=j.id and s.status='active' and not s.is_demo and l.freshness<>'closed')
    order by j.published_at desc,j.id limit 500
  ) j;
  return jsonb_build_object('owners',owners,'jobs',jobs,'at',now());
end $$;

create function public.notification_radar_stage(p_owner uuid,p_revision bigint,p_matches jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare p public.notification_preferences%rowtype; n integer;
begin
  if jsonb_typeof(p_matches) is distinct from 'array' then raise exception 'RF_INVALID_INPUT';end if;
  if jsonb_array_length(p_matches)>100 then raise exception 'RF_INVALID_INPUT';end if;
  select * into p from public.notification_preferences where user_id=p_owner and revision=p_revision
    and enabled and next_digest_at<=now() for update skip locked;
  if not found or not public.identity_is_active(p_owner) then return 0;end if;
  insert into public.notification_events(user_id,kind,subject_id,version_key,radar_proof)
  select p_owner,'radar-match',j.id,j.published_at::text,
    jsonb_build_object('versionId',m->'versionId','searches',m->'searches')
  from jsonb_array_elements(p_matches) m join public.jobs j on j.id=(m->>'jobId')::uuid
    and j.published_at::text=m->>'key'
  where jsonb_typeof(m->'searches')='array'
    and exists(select 1 from public.job_versions v where v.job_id=j.id
      and v.version=j.current_version and v.id::text=m->>'versionId')
    and public.catalog_job_visible(j.id)
  on conflict (user_id,kind,subject_id,version_key) do update set radar_proof=excluded.radar_proof
    where notification_events.radar_proof is distinct from excluded.radar_proof;
  get diagnostics n=row_count;
  update public.notification_preferences set radar_scanned_at=clock_timestamp() where user_id=p_owner;
  return n;
end $$;

create function public.notification_radar_event_current(
  e public.notification_events, p public.notification_preferences
) returns boolean language sql stable security definer set search_path='' as $$
  select exists(
    select 1 from public.jobs j
    join public.job_versions v on v.job_id=j.id and v.version=j.current_version
    cross join lateral public.notification_live_radar_searches(p.user_id,p.radar_subscriptions) s
    cross join lateral jsonb_array_elements(e.radar_proof->'searches') proof
    where j.id=e.subject_id and j.published_at::text=e.version_key
      and j.published_at between greatest(now()-interval '7 days',(s.since_value#>>'{}')::timestamptz) and now()
      and v.id::text=e.radar_proof->>'versionId' and public.catalog_job_visible(j.id)
      and s.search_id=proof->>'id' and s.since_value=proof->'since' and s.fingerprint=proof->>'fingerprint'
      and exists(select 1 from public.job_sources l join public.sources source on source.id=l.source_id
        where l.job_id=j.id and l.freshness<>'closed' and not source.is_demo and source.status='active'
          and public.catalog_valid_link(source.id,l.original_url) and source.permitted_fields @> public.catalog_required_fields(v.id)
          and (not coalesce((s.preferences->>'recentValidation')::boolean,false)
            or (l.freshness='current' and l.last_validated_at between now()-interval '168 hours' and now())))
  )
$$;

create or replace function public.notification_event_current(e public.notification_events) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.notification_preferences p where p.user_id=e.user_id and p.enabled and public.identity_is_active(p.user_id) and
 case e.kind
 when 'followup' then p.followups and exists(select 1 from public.follow_up_tasks f join public.applications a on a.id=f.application_id
 where f.id=e.subject_id and a.user_id=e.user_id and a.stage<>'Closed' and not f.completed and f.due_at::text=e.version_key
 and f.due_at between now()-interval '7 days' and now()+interval '24 hours')
 when 'job-change' then p.job_changes and exists(select 1 from public.applications a join public.jobs j on j.id=a.job_id
 join public.job_versions v on v.job_id=j.id and v.version=j.current_version
 where a.id=e.subject_id and a.user_id=e.user_id and a.stage<>'Closed' and v.id::text=e.version_key
 and a.job_snapshot->>'jobVersionId'<>v.id::text and public.catalog_job_visible(j.id))
 when 'radar-match' then public.notification_radar_event_current(e,p)
 when 'new-job' then p.new_jobs and exists(select 1 from public.jobs j where j.id=e.subject_id and j.published_at::text=e.version_key
 and j.published_at>=p.enabled_at and j.published_at>=now()-interval '7 days' and public.catalog_job_visible(j.id)
 and exists(select 1 from public.job_sources l join public.sources s on s.id=l.source_id where l.job_id=j.id and not s.is_demo))
 else false end)
$$;

create or replace function public.notification_prepare() returns integer language plpgsql security definer set search_path='' as $$
declare p public.notification_preferences%rowtype;ids uuid[];n integer:=0;
begin
 -- Sending with an expired lease is ambiguous: never automatically send it again.
 update public.notification_deliveries set state='unknown',settled_at=clock_timestamp() where state='sending' and lease_until<clock_timestamp();
 update public.notification_deliveries set state='queued',token=null,lease_until=null where state='claimed' and lease_until<clock_timestamp();
 for p in select * from public.notification_preferences where enabled and next_digest_at<=clock_timestamp()
 and public.identity_is_active(user_id)
 and (radar_scanned_at>=next_digest_at or not exists(
   select 1 from public.notification_live_radar_searches(user_id,radar_subscriptions)))
 order by next_digest_at,user_id limit 50 for update skip locked loop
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

create or replace function public.notification_claim_supported(p_radar boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare d public.notification_deliveries%rowtype;t uuid:=gen_random_uuid();
begin
 select * into d from public.notification_deliveries where state='queued' and ready_at<=clock_timestamp()
  and (p_radar or not exists(select 1 from public.notification_events e
    where e.id=any(notification_deliveries.event_ids) and e.kind='radar-match'))
 order by ready_at,id limit 1 for update skip locked;
 if not found then return null;end if;
 update public.notification_deliveries set state='claimed',token=t,lease_until=clock_timestamp()+interval '2 minutes' where id=d.id;
 return jsonb_build_object('id',d.id,'token',t);
end $$;

create or replace function public.notification_begin(p_id uuid,p_token uuid) returns jsonb language plpgsql security definer set search_path='' as $$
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
 'jobChanges',count(*) filter(where e.kind='job-change'),'newJobs',count(*) filter(where e.kind='new-job'),
 'radarMatches',count(*) filter(where e.kind='radar-match')) into ids,counts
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

-- Older workers can continue handling ordinary mail during a rolling deployment.
create or replace function public.notification_claim() returns jsonb language sql security definer set search_path='' as $$
  select public.notification_claim_supported(false)
$$;
revoke all on function public.notification_live_radar_searches(uuid,jsonb),
  public.notification_radar_snapshot(integer),public.notification_radar_stage(uuid,bigint,jsonb),
  public.notification_radar_event_current(public.notification_events,public.notification_preferences),
  public.notification_claim_supported(boolean) from public,anon,authenticated,service_role;
grant execute on function public.notification_radar_snapshot(integer),
  public.notification_radar_stage(uuid,bigint,jsonb),public.notification_claim_supported(boolean) to service_role;
