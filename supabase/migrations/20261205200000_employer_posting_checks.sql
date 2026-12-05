-- Keep employer observations separate from syndicated source attribution and disposition.
create table public.job_employer_checks (
  source_link_id uuid primary key references public.job_sources(id) on delete cascade,
  source_url text not null,
  provider text not null check(provider in ('greenhouse','lever','lever-eu','ashby')),
  board text not null check(board ~ '^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$'),
  posting_id text not null check(
    (provider='greenhouse' and posting_id ~ '^[1-9][0-9]{0,15}$')
    or (provider<>'greenhouse' and posting_id ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$')
  ),
  status text not null default 'pending' check(status in ('pending','listed','not-listed','unavailable')),
  checked_at timestamptz,
  next_check_at timestamptz not null default clock_timestamp(),
  lease_token uuid,
  lease_until timestamptz
);
create index job_employer_checks_due on public.job_employer_checks(next_check_at,source_link_id);
alter table public.job_employer_checks enable row level security;
revoke all on public.job_employer_checks from public,anon,authenticated,service_role;

create function public.catalog_employer_read(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform public.identity_require_admin();
  return (
    select jsonb_build_object('posting',jsonb_build_object('provider',c.provider,'board',c.board,'postingId',c.posting_id),
      'status',c.status,'checkedAt',c.checked_at)
    from public.job_employer_checks c join public.job_sources l on l.id=c.source_link_id and l.original_url=c.source_url
    where c.source_link_id=p_id
  );
end $$;

create function public.catalog_employer_set(p_id uuid, p_job uuid, p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=public.catalog_lock(); v_source_url text;
begin
  select l.original_url into v_source_url
  from public.job_sources l join public.sources s on s.id=l.source_id
  where l.id=p_id and l.job_id=p_job and not s.is_demo and s.status='active'
    and l.freshness<>'closed' and public.catalog_valid_link(s.id,l.original_url)
    and exists(select 1 from public.jobs j join public.job_versions v on v.job_id=j.id and v.version=j.current_version
      where j.id=l.job_id and s.permitted_fields @> public.catalog_required_fields(v.id))
    and public.catalog_job_visible(p_job);
  if not found then raise exception 'RF_NOT_FOUND';end if;
  if p_data is null then
    delete from public.job_employer_checks where source_link_id=p_id;
    if found then perform public.catalog_touch(actor,'employer.check_removed',p_job);end if;
    return null;
  end if;
  if not public.application_keys(p_data,array['provider','board','postingId'])
    or jsonb_typeof(p_data->'provider') is distinct from 'string'
    or jsonb_typeof(p_data->'board') is distinct from 'string'
    or jsonb_typeof(p_data->'postingId') is distinct from 'string'
    or p_data->>'provider' not in ('greenhouse','lever','lever-eu','ashby')
    or p_data->>'board' !~ '^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$'
    or (p_data->>'provider'='greenhouse' and p_data->>'postingId' !~ '^[1-9][0-9]{0,15}$')
    or (p_data->>'provider'<>'greenhouse' and p_data->>'postingId' !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$')
  then raise exception 'RF_INVALID_INPUT';end if;
  insert into public.job_employer_checks(source_link_id,source_url,provider,board,posting_id)
  values(p_id,v_source_url,p_data->>'provider',p_data->>'board',p_data->>'postingId')
  on conflict(source_link_id) do update set source_url=excluded.source_url,provider=excluded.provider,
    board=excluded.board,posting_id=excluded.posting_id,status='pending',checked_at=null,
    next_check_at=clock_timestamp(),lease_token=null,lease_until=null
  where (job_employer_checks.source_url,job_employer_checks.provider,job_employer_checks.board,job_employer_checks.posting_id)
    is distinct from (excluded.source_url,excluded.provider,excluded.board,excluded.posting_id);
  if found then perform public.catalog_touch(actor,'employer.check_configured',p_job);end if;
  return public.catalog_employer_read(p_id);
end $$;

create function public.catalog_employer_claim() returns jsonb
language plpgsql security definer set search_path='' as $$
declare c public.job_employer_checks%rowtype; token uuid:=gen_random_uuid();
begin
  select checks.* into c from public.job_employer_checks checks
  join public.job_sources l on l.id=checks.source_link_id and l.original_url=checks.source_url
  join public.sources s on s.id=l.source_id and not s.is_demo and s.status='active'
  where checks.next_check_at<=clock_timestamp() and (checks.lease_until is null or checks.lease_until<=clock_timestamp())
    and l.freshness<>'closed' and public.catalog_valid_link(s.id,l.original_url)
    and exists(select 1 from public.jobs j join public.job_versions v on v.job_id=j.id and v.version=j.current_version
      where j.id=l.job_id and s.permitted_fields @> public.catalog_required_fields(v.id)) and public.catalog_job_visible(l.job_id)
  order by checks.next_check_at,checks.source_link_id limit 1 for update of checks skip locked;
  if not found then return null;end if;
  update public.job_employer_checks set lease_token=token,lease_until=clock_timestamp()+interval '45 seconds'
    where source_link_id=c.source_link_id;
  return jsonb_build_object('id',c.source_link_id,'token',token,
    'posting',jsonb_build_object('provider',c.provider,'board',c.board,'postingId',c.posting_id));
end $$;

create function public.catalog_employer_settle(p_id uuid,p_token uuid,p_status text) returns boolean
language plpgsql security definer set search_path='' as $$
declare target_job uuid;
begin
  if p_status is null or p_status not in ('listed','not-listed','unavailable') then raise exception 'RF_INVALID_INPUT';end if;
  perform pg_advisory_xact_lock(hashtextextended('catalog:write',0));
  update public.job_employer_checks c
  set status=p_status, checked_at=clock_timestamp(),lease_token=null,lease_until=null,
    next_check_at=clock_timestamp()+case p_status when 'listed' then interval '24 hours' else interval '6 hours' end
  from public.job_sources l join public.sources s on s.id=l.source_id
  where c.source_link_id=p_id and c.lease_token=p_token and c.lease_until>clock_timestamp()
    and l.id=c.source_link_id and l.original_url=c.source_url and l.freshness<>'closed'
    and s.status='active' and not s.is_demo and public.catalog_valid_link(s.id,l.original_url)
    and exists(select 1 from public.jobs j join public.job_versions v on v.job_id=j.id and v.version=j.current_version
      where j.id=l.job_id and s.permitted_fields @> public.catalog_required_fields(v.id)) and public.catalog_job_visible(l.job_id)
  returning l.job_id into target_job;
  if not found then return false;end if;
  perform public.catalog_touch(null,'employer.observed.'||p_status,target_job);
  return true;
end $$;

create function public.catalog_employer_recent(p_id uuid,p_url text,p_at timestamptz) returns boolean
language sql stable security definer set search_path='' as $$
  select not exists(select 1 from public.job_employer_checks c where c.source_link_id=p_id and c.source_url=p_url
    and (c.status<>'listed' or c.checked_at is null or c.checked_at not between p_at-interval '168 hours' and p_at))
$$;

-- Only share the observation; the editor's employer verification target is private.
alter function public.catalog_job_json(uuid) rename to catalog_job_json_before_employer_checks;
create function public.catalog_job_json(p_job uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select case when j is null then null else jsonb_set(j,'{sources}',coalesce((
    select jsonb_agg(item||case when c.source_link_id is null then '{}'::jsonb else
      jsonb_build_object('employerCheck',jsonb_build_object('status',c.status,'checkedAt',c.checked_at)) end order by n)
    from jsonb_array_elements(j->'sources') with ordinality s(item,n)
    left join public.job_employer_checks c on c.source_link_id=(item->>'id')::uuid and c.source_url=item->>'url'
  ),'[]'::jsonb)) end
  from (select public.catalog_job_json_before_employer_checks(p_job) j) original
$$;

revoke all on function public.catalog_employer_read(uuid),public.catalog_employer_set(uuid,uuid,jsonb),
  public.catalog_employer_claim(),public.catalog_employer_settle(uuid,uuid,text),
  public.catalog_employer_recent(uuid,text,timestamptz),public.catalog_job_json_before_employer_checks(uuid),
  public.catalog_job_json(uuid) from public,anon,authenticated,service_role;
grant execute on function public.catalog_employer_read(uuid),public.catalog_employer_set(uuid,uuid,jsonb) to authenticated;
grant execute on function public.catalog_employer_claim(),public.catalog_employer_settle(uuid,uuid,text),public.catalog_job_json(uuid) to service_role;

create or replace function public.catalog_search_jobs(p_filters jsonb,p_after uuid default null,p_revision bigint default null,p_limit integer default 20) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
 v_revision bigint; v_data jsonb; v_last uuid; v_more boolean; v_counts jsonb;
 v_newest boolean := coalesce(p_filters->>'sort'='newest',false);
 v_after_at timestamptz := '-infinity';
 v_recent_validation boolean := coalesce(p_filters->>'freshness'='recent-validation',false);
 v_salary_stated boolean := coalesce(p_filters->>'salaryDisclosure'='stated',false);
 v_work_auth_stated boolean := coalesce(p_filters->>'workAuthorizationDisclosure'='stated',false);
begin
 if p_filters is null or jsonb_typeof(p_filters)<>'object' or p_limit is null or p_limit not between 1 and 50 or length(coalesce(p_filters->>'q',''))>200
 or (p_filters?'sort' and p_filters->>'sort' is distinct from 'newest')
 or (p_filters?'freshness' and p_filters->>'freshness' is distinct from 'recent-validation')
 or (p_filters?'salaryDisclosure' and p_filters->>'salaryDisclosure' is distinct from 'stated')
 or (p_filters?'workAuthorizationDisclosure' and p_filters->>'workAuthorizationDisclosure' is distinct from 'stated') then raise exception 'RF_INVALID_INPUT';end if;
 select revision into v_revision from public.catalog_state where singleton;
 if p_after is not null and (p_revision is null or p_revision<>v_revision) then raise exception 'RF_CONFLICT';end if;
 if v_newest and p_after is not null then
   select coalesce(j.published_at,'-infinity'::timestamptz) into v_after_at
     from public.jobs j where j.id=p_after and public.catalog_job_visible(j.id);
   if not found then raise exception 'RF_CONFLICT'; end if;
 end if;
 with candidates as (
 select j.id,v.id as version_id,v.specialization,
 case when v_newest then coalesce(j.published_at,'-infinity'::timestamptz) else '-infinity'::timestamptz end as sort_at
 from public.jobs j join public.job_versions v on v.job_id=j.id and v.version=j.current_version join public.job_specializations sp on sp.id=v.specialization
 where public.catalog_job_visible(j.id)
 and (not p_filters?'track' or v.track=p_filters->>'track') and (not p_filters?'workplace' or v.workplace=p_filters->>'workplace')
 and (not p_filters?'level' or v.level=p_filters->>'level') and (not p_filters?'location' or public.catalog_location_matches(v.location,p_filters->>'location'))
 and (not v_salary_stated or v.salary_min is not null or v.salary_max is not null)
 and (not v_work_auth_stated or nullif(btrim(v.conditions->>'workAuthorization',
   U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'), '') is not null)
 and (not v_recent_validation or exists (
   select 1 from public.job_sources l join public.sources s on s.id=l.source_id
   where l.job_id=j.id and l.freshness='current' and s.status='active' and not s.is_demo
     and l.last_validated_at between now()-interval '168 hours' and now()
     and public.catalog_employer_recent(l.id,l.original_url,now())
     and public.catalog_valid_link(s.id,l.original_url)
     and s.permitted_fields @> public.catalog_required_fields(v.id)
 ))
 and not exists(select 1 from regexp_split_to_table(lower(btrim(coalesce(p_filters->>'q',''))),'\s+') term where term<>'' and position(term in lower(v.title||' '||v.company_name||' '||coalesce(v.location,'')||' '||v.summary||' '||coalesce(v.conditions->>'workAuthorization','')||' '||coalesce(v.conditions->>'education','')||' '||sp.title||' '||array_to_string(sp.aliases,' ')||' '||array_to_string(v.responsibilities,' ')||' '||coalesce((select string_agg(t.title||' '||t.summary||' '||array_to_string(t.responsibilities,' '),' ') from public.job_version_translations t where t.job_version_id=v.id),'')||' '||coalesce((select string_agg(r.text||' '||coalesce((select string_agg(k.id||' '||public.dictionary_search_terms(k.id),' ') from public.job_skill_links l join public.skills k on k.id=l.canonical_skill_id where l.requirement_id=r.id),''),' ') from public.job_requirements r where r.job_version_id=v.id),'')))=0)
 ),filtered as (select * from candidates c where (not p_filters?'specialization' or c.specialization=p_filters->>'specialization')),
 page as (
   select * from filtered
   where p_after is null or sort_at<v_after_at or (sort_at=v_after_at and id>p_after)
   order by sort_at desc,id limit p_limit+1
 ),shown as(select * from page order by sort_at desc,id limit p_limit)
 select coalesce((select jsonb_agg(public.catalog_job_json(id) order by sort_at desc,id) from shown),'[]'::jsonb),
 (select id from shown order by sort_at,id desc limit 1),(select count(*)>p_limit from page),
 coalesce((select jsonb_object_agg(specialization,n) from(select specialization,count(*) n from candidates group by specialization)c),'{}'::jsonb)
 into v_data,v_last,v_more,v_counts;
 return jsonb_build_object('data',v_data,'lastId',case when v_more then v_last end,'revision',v_revision,'counts',v_counts,'sort',case when v_newest then 'newest' else 'catalog' end,
 'freshness',case when v_recent_validation then 'recent-validation' end,
 'salaryDisclosure',case when v_salary_stated then 'stated' end,
 'workAuthorizationDisclosure',case when v_work_auth_stated then 'stated' end);
end $$;

create or replace function public.notification_radar_event_current(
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
            or (l.freshness='current' and l.last_validated_at between now()-interval '168 hours' and now()
              and public.catalog_employer_recent(l.id,l.original_url,now()))))
  )
$$;

update public.catalog_state set revision=revision+1 where singleton;
