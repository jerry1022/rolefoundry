-- Apply the same disclosure filters to the public catalog and saved Radar queries.
select pg_advisory_xact_lock(hashtextextended('catalog:write',0));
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

update public.catalog_state set revision=revision+1 where singleton;

alter function public.job_radar_read() rename to job_radar_read_v2;

create function public.job_radar_change_v2(p_data jsonb) returns jsonb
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
   ||array(select flag from unnest(array['recentValidation','salaryDisclosed','workAuthorizationStated']) flag where p?flag))
 or exists(select 1 from unnest(array['recentValidation','salaryDisclosed','workAuthorizationStated']) flag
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
 return public.job_radar_read_v2();
end $$;

-- Old readers validate the active preferences strictly, including after a rollback.
create function public.job_radar_read() returns jsonb
language sql security invoker set search_path='' as $$
 select case when jsonb_typeof(state->'preferences')='object' then
   jsonb_set(state-'savedSearches','{preferences}',
     (state->'preferences')-array['recentValidation','salaryDisclosed','workAuthorizationStated'])
 else state-'savedSearches' end
 from (select public.job_radar_read_v2() as state) radar
$$;
create or replace function public.job_radar_change(p_data jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
begin
 perform public.job_radar_change_v2(p_data);
 return public.job_radar_read();
end $$;
revoke all on function public.job_radar_read(),public.job_radar_change_v2(jsonb)
 from public,anon,authenticated,service_role;
grant execute on function public.job_radar_read(),public.job_radar_change_v2(jsonb) to authenticated;
