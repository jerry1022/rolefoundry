-- Keep skill filters in Radar and respect canonical skill changes on reads and delivery.
create function public.job_radar_resolved_skills(preferences jsonb)
returns jsonb language sql stable security definer set search_path='' as $$
  select case
    when preferences?'requiredSkill' then jsonb_set(preferences,'{requiredSkill}',
      to_jsonb(coalesce(public.dictionary_resolve_id(preferences->>'requiredSkill'),preferences->>'requiredSkill')))
    when preferences?'preferredSkill' then jsonb_set(preferences,'{preferredSkill}',
      to_jsonb(coalesce(public.dictionary_resolve_id(preferences->>'preferredSkill'),preferences->>'preferredSkill')))
    else preferences
  end
$$;

create function public.job_radar_read_v4() returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();r public.job_radar_preferences%rowtype;
begin
  select * into r from public.job_radar_preferences where user_id=u;
  return jsonb_build_object(
    'ownerId',u,'revision',coalesce(r.revision,0),'lastReviewedAt',r.last_reviewed_at,
    'preferences',public.job_radar_resolved_skills(r.preferences),
    'savedSearches',(select coalesce(jsonb_agg(
      jsonb_set(search,'{preferences}',public.job_radar_resolved_skills(search->'preferences'))
      order by position),'[]'::jsonb)
      from jsonb_array_elements(r.saved_searches) with ordinality as s(search,position))
  );
end
$$;

create function public.job_radar_change_v4(p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=public.application_private_lock();
 r public.job_radar_preferences%rowtype;
 p jsonb; searches jsonb; search_value jsonb; v_id uuid; v_name text;
 v_operation text:=p_data->>'operation';
begin
 if v_operation is null or v_operation not in ('save','clear','review','save-search','delete-search')
 or not public.application_keys(p_data,case v_operation
   when 'save' then array['operation','expectedRevision','preferences']
   when 'save-search' then array['operation','expectedRevision','searchId','name','preferences']
   when 'delete-search' then array['operation','expectedRevision','searchId']
   else array['operation','expectedRevision'] end)
 or jsonb_typeof(p_data->'expectedRevision') is distinct from 'number'
 then raise exception 'RF_INVALID_INPUT'; end if;

 select * into r from public.job_radar_preferences where user_id=u for update;
 if p_data->'expectedRevision'<>to_jsonb(coalesce(r.revision,0)) then raise exception 'RF_CONFLICT';end if;
 searches:=coalesce(r.saved_searches,'[]'::jsonb);

 if v_operation in ('save','save-search') then
 p:=p_data->'preferences';
 if not public.application_keys(p,array['query','track','workplaces','levels','location','experienceYears','minimumSalary','currency','interval','includeUnknown']
   ||array(select flag from unnest(array['recentValidation','employerConfirmed','salaryDisclosed','workAuthorizationStated','requiredSkill','preferredSkill']) flag where p?flag))
 or p ?& array['requiredSkill','preferredSkill']
 or exists(select 1 from unnest(array['requiredSkill','preferredSkill']) field
   where p?field and (jsonb_typeof(p->field) is distinct from 'string'
     or p->>field !~ '^[a-z0-9][a-z0-9._-]{0,63}$'))
 or exists(select 1 from unnest(array['recentValidation','employerConfirmed','salaryDisclosed','workAuthorizationStated']) flag
   where p?flag and p->flag is distinct from 'true'::jsonb)
 or jsonb_typeof(p->'query') is distinct from 'string' or not public.application_text(p->>'query',200)
 or jsonb_typeof(p->'location') is distinct from 'string' or not public.application_text(p->>'location',200)
 or jsonb_typeof(p->'track') is distinct from 'string' or p->>'track' not in ('','Engineering & data','Product & strategy','Marketing & operations','Design & content')
 or jsonb_typeof(p->'currency') is distinct from 'string' or p->>'currency' !~ '^[A-Z]{3}$'
 or jsonb_typeof(p->'interval') is distinct from 'string' or p->>'interval' not in ('hour','month','year')
 or jsonb_typeof(p->'includeUnknown') is distinct from 'boolean'
 or jsonb_typeof(p->'workplaces') is distinct from 'array' or jsonb_typeof(p->'levels') is distinct from 'array'
 or jsonb_typeof(p->'experienceYears') not in ('number','null') or jsonb_typeof(p->'minimumSalary') not in ('number','null') then raise exception 'RF_INVALID_INPUT';end if;
 if jsonb_array_length(p->'workplaces')>3 or exists(select 1 from jsonb_array_elements(p->'workplaces') x where jsonb_typeof(x)<>'string' or x#>>'{}' not in ('Remote','Hybrid','On-site'))
 or (select count(*)<>count(distinct x) from jsonb_array_elements(p->'workplaces') x)
 or jsonb_array_length(p->'levels')>5 or exists(select 1 from jsonb_array_elements(p->'levels') x where jsonb_typeof(x)<>'string' or x#>>'{}' not in ('Intern','Entry','Mid','Senior','Lead'))
 or (select count(*)<>count(distinct x) from jsonb_array_elements(p->'levels') x)
 or (p->>'experienceYears')::numeric not between 0 and 80
 or (p->>'minimumSalary')::numeric<=0 or (p->>'minimumSalary')::numeric>1000000000 then raise exception 'RF_INVALID_INPUT';end if;

 elsif v_operation='review' and r.preferences is null then raise exception 'RF_CONFLICT';end if;

 if v_operation in ('save-search','delete-search') then
   if jsonb_typeof(p_data->'searchId') is distinct from 'string'
     and not (v_operation='save-search' and p_data->'searchId'='null'::jsonb)
   then raise exception 'RF_INVALID_INPUT'; end if;
   if p_data->>'searchId' is not null then
     if p_data->>'searchId' !~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
     then raise exception 'RF_INVALID_INPUT'; end if;
     v_id:=(p_data->>'searchId')::uuid;
     if not exists (select from jsonb_array_elements(searches) e where e->>'id'=v_id::text)
     then raise exception 'RF_NOT_FOUND'; end if;
   end if;
   if v_operation='save-search' then
     v_name:=btrim(p_data->>'name');
     if jsonb_typeof(p_data->'name') is distinct from 'string'
       or not public.application_text(v_name,60,false) or v_name ~ '[[:cntrl:]]' then raise exception 'RF_INVALID_INPUT'; end if;
     if exists (
       select from jsonb_array_elements(searches) e
       where lower(e->>'name')=lower(v_name) and e->>'id' is distinct from v_id::text
     ) then raise exception 'RF_CONFLICT'; end if;
     if v_id is null then
       if jsonb_array_length(searches)>=8 then raise exception 'RF_CONFLICT'; end if;
       v_id:=gen_random_uuid();
       searches:=searches||jsonb_build_array(jsonb_build_object('id',v_id,'name',v_name,'preferences',p));
     else
       search_value:=jsonb_build_object('id',v_id,'name',v_name,'preferences',p);
       select jsonb_agg(case when item->>'id'=v_id::text then search_value else item end order by ordinal)
       into searches from jsonb_array_elements(searches) with ordinality as e(item,ordinal);
     end if;
   else
     select coalesce(jsonb_agg(item order by ordinal),'[]'::jsonb)
       into searches from jsonb_array_elements(searches) with ordinality as e(item,ordinal)
       where item->>'id'<>v_id::text;
   end if;
 end if;

 perform public.account_export_invalidate(u);
 insert into public.job_radar_preferences(user_id,revision,preferences,last_reviewed_at,saved_searches)
 values(u,coalesce(r.revision,0)+1,case when v_operation='save' then p when v_operation='clear' then null else r.preferences end,
 case when v_operation='review' then clock_timestamp() when v_operation='clear' then null else r.last_reviewed_at end,searches)
 on conflict(user_id) do update set revision=excluded.revision,preferences=excluded.preferences,
 last_reviewed_at=excluded.last_reviewed_at,saved_searches=excluded.saved_searches;
 return public.job_radar_read_v4();
end $$;

-- Hide newer skill searches from clients which cannot apply them.
create or replace function public.job_radar_read_v3() returns jsonb
language sql security definer set search_path='' as $$
  select state || jsonb_build_object(
    'preferences',case when state->'preferences' ?| array['requiredSkill','preferredSkill']
      then null else state->'preferences' end,
    'savedSearches',(select coalesce(jsonb_agg(search order by position),'[]'::jsonb)
      from jsonb_array_elements(state->'savedSearches') with ordinality as s(search,position)
      where not (search->'preferences' ?| array['requiredSkill','preferredSkill']))
  )
  from (select public.job_radar_read_v4() state) radar
$$;

create or replace function public.job_radar_change_v3(p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if p_data->'preferences' ?| array['requiredSkill','preferredSkill'] then
    raise exception 'RF_INVALID_INPUT';
  end if;
  perform public.job_radar_change_v4(p_data);
  return public.job_radar_read_v3();
end
$$;

revoke all on function public.job_radar_resolved_skills(jsonb),
  public.job_radar_read_v4(),public.job_radar_change_v4(jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.job_radar_read_v4(),public.job_radar_change_v4(jsonb)
  to authenticated;

create or replace function public.notification_live_radar_searches(u uuid, subscriptions jsonb)
returns table(search_id text, since_value jsonb, preferences jsonb, fingerprint text)
language sql stable security definer set search_path='' as $$
  select s->>'id', subscriptions->(s->>'id'), public.job_radar_resolved_skills(s->'preferences'),
    md5((s->'preferences')::text)
  from public.job_radar_preferences r cross join lateral jsonb_array_elements(r.saved_searches) s
  where r.user_id=u and subscriptions ? (s->>'id')
$$;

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
      and (
        not (s.preferences ?| array['requiredSkill','preferredSkill'])
        or exists (
          select 1 from public.job_requirements r
          join public.job_skill_links l on l.requirement_id=r.id
          where r.job_version_id=v.id and l.canonical_skill_id=
            public.dictionary_resolve_id(coalesce(s.preferences->>'requiredSkill',s.preferences->>'preferredSkill'))
          having case when s.preferences?'preferredSkill'
            then bool_or(r.priority='preferred') and not bool_or(r.priority='mandatory')
            else bool_or(r.priority='mandatory') end
        )
      )
      and exists(select 1 from public.job_sources l join public.sources source on source.id=l.source_id
        where l.job_id=j.id and l.freshness<>'closed' and not source.is_demo and source.status='active'
          and public.catalog_valid_link(source.id,l.original_url) and source.permitted_fields @> public.catalog_required_fields(v.id)
          and case
            when s.preferences->'employerConfirmed'='true'::jsonb then
              l.freshness='current' and l.last_validated_at between now()-interval '168 hours' and now()
              and exists(select 1 from public.job_employer_checks c
                where c.source_link_id=l.id and c.source_url=l.original_url and c.status='listed'
                  and c.checked_at between now()-interval '168 hours' and now())
            when s.preferences->'recentValidation'='true'::jsonb then
              l.freshness='current' and l.last_validated_at between now()-interval '168 hours' and now()
              and public.catalog_employer_recent(l.id,l.original_url,now())
            else true
          end)
  )
$$;

notify pgrst, 'reload schema';
