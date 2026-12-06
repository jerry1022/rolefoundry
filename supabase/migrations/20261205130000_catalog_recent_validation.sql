-- Filter on recent successful validation of a permitted current source.
select pg_advisory_xact_lock(hashtextextended('catalog:write',0));
create or replace function public.catalog_search_jobs(p_filters jsonb,p_after uuid default null,p_revision bigint default null,p_limit integer default 20) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
 v_revision bigint; v_data jsonb; v_last uuid; v_more boolean; v_counts jsonb;
 v_newest boolean := coalesce(p_filters->>'sort'='newest',false);
 v_after_at timestamptz := '-infinity';
 v_recent_validation boolean := coalesce(p_filters->>'freshness'='recent-validation',false);
begin
 if p_filters is null or jsonb_typeof(p_filters)<>'object' or p_limit is null or p_limit not between 1 and 50 or length(coalesce(p_filters->>'q',''))>200
 or (p_filters?'sort' and p_filters->>'sort' is distinct from 'newest')
 or (p_filters?'freshness' and p_filters->>'freshness' is distinct from 'recent-validation') then raise exception 'RF_INVALID_INPUT';end if;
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
 'freshness',case when v_recent_validation then 'recent-validation' end);
end $$;

update public.catalog_state set revision=revision+1 where singleton;
