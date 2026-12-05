-- Named searches share the active radar's owner lock, revision and privacy lifecycle.
alter table public.job_radar_preferences
 add column saved_searches jsonb not null default '[]'::jsonb
 check(jsonb_typeof(saved_searches)='array' and jsonb_array_length(saved_searches)<=8);

create or replace function public.job_radar_read() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();r public.job_radar_preferences%rowtype;begin
 select * into r from public.job_radar_preferences where user_id=u;
 return jsonb_build_object('ownerId',u,'revision',coalesce(r.revision,0),'preferences',r.preferences,'lastReviewedAt',r.last_reviewed_at,'savedSearches',coalesce(r.saved_searches,'[]'::jsonb));
end $$;
create or replace function public.job_radar_change(p_data jsonb) returns jsonb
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
 if not public.application_keys(p,array['query','track','workplaces','levels','location','experienceYears','minimumSalary','currency','interval','includeUnknown'])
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
 return public.job_radar_read();
end $$;

alter function public.account_export_snapshot(uuid) rename to account_export_snapshot_before_radar_searches;
create function public.account_export_snapshot(u uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare v jsonb:=public.account_export_snapshot_before_radar_searches(u);begin
 return jsonb_set(v,'{data,jobRadarSearches}',coalesce((select saved_searches from public.job_radar_preferences where user_id=u),'[]'::jsonb));
end $$;
revoke all on function public.account_export_snapshot(uuid),public.account_export_snapshot_before_radar_searches(uuid) from public,anon,authenticated,service_role;
grant execute on function public.account_export_snapshot(uuid),public.account_export_snapshot_before_radar_searches(uuid) to service_role;
