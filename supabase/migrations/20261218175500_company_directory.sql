-- The public directory only needs titles, mandatory skill positions and source status.
-- Read the same first 300 visible jobs as six newest-first pages in a single snapshot.
create function public.catalog_company_directory(p_required_skill text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_skill text;
  result jsonb;
begin
  if p_required_skill is not null then
    if p_required_skill !~ '^[a-z0-9][a-z0-9._-]{0,63}$' then
      raise exception 'RF_INVALID_INPUT';
    end if;
    v_skill := public.dictionary_resolve_id(p_required_skill);
  end if;

  with candidates as materialized (
    select j.id, j.published_at, j.expires_at, v.id as version_id
    from public.jobs j
    join public.job_versions v on v.job_id=j.id and v.version=j.current_version
    join public.job_specializations sp on sp.id=v.specialization
    where j.status='published' and public.catalog_job_visible(j.id)
      and (p_required_skill is null or exists (
        select 1 from public.job_requirements r
        join public.job_skill_links l on l.requirement_id=r.id
        where r.job_version_id=v.id and r.priority='mandatory' and l.canonical_skill_id=v_skill
      ))
    order by coalesce(j.published_at,'-infinity'::timestamptz) desc, j.id
    limit 301
  ), shown as materialized (
    select * from candidates
    order by coalesce(published_at,'-infinity'::timestamptz) desc, id limit 300
  ), labels as materialized (
    select s->>'id' as skill, s->>'nameEn' as en,
           coalesce(nullif(btrim(s->>'nameZhTw'),''),s->>'nameEn') as zh
    from public.dictionary_versions d
    cross join lateral jsonb_array_elements(d.snapshot->'skills') s
    where d.version=public.dictionary_current_version()
  ), requirements as (
    -- The interview exercise uses the array position among ALL requirements.
    select r.id, r.priority, r.job_version_id,
           row_number() over (partition by r.job_version_id order by r.ordinal)-1 as position
    from public.job_requirements r join shown j on j.version_id=r.job_version_id
  ), first_mentions as (
    select r.job_version_id, l.canonical_skill_id as skill, min(r.position) as position
    from requirements r join public.job_skill_links l on l.requirement_id=r.id
    where r.priority='mandatory'
    group by r.job_version_id,l.canonical_skill_id
  ), tags as (
    select f.job_version_id, jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'skill',f.skill,'index',f.position,'en',l.en,'zh',l.zh
    )) order by f.position,f.skill) as required
    from first_mentions f left join labels l on l.skill=f.skill
    group by f.job_version_id
  ), links as (
    -- Match the published source policy per link, including multi-source postings.
    select j.id, jsonb_agg(jsonb_build_object(
      'id',l.id,'url',l.original_url,'isDemo',s.is_demo,'freshness',l.freshness,
      'lastValidatedAt',l.last_validated_at
    ) || case when c.source_link_id is null then '{}'::jsonb else
      jsonb_build_object('employerCheck',jsonb_build_object('status',c.status,'checkedAt',c.checked_at))
    end order by l.id) as sources
    from shown j join public.job_sources l on l.job_id=j.id
    join public.sources s on s.id=l.source_id
    left join public.job_employer_checks c on c.source_link_id=l.id and c.source_url=l.original_url
    where l.freshness<>'closed' and s.status='active' and public.catalog_valid_link(s.id,l.original_url)
      and s.permitted_fields @> public.catalog_required_fields(j.version_id)
    group by j.id
  )
  select jsonb_build_object('partial',(select count(*)>300 from candidates),
    'data',coalesce(jsonb_agg(jsonb_build_object(
      'id',j.id,'versionId',j.version_id,'publishedAt',j.published_at,'expiresAt',j.expires_at,
      'company',v.company_name,'title',v.title,'specialization',v.specialization,
      'location',v.location,'workplace',v.workplace,
      'salaryDisclosed',v.salary_min is not null or v.salary_max is not null,
      'required',coalesce(tags.required,'[]'::jsonb),'sources',links.sources
    ) || case when t.title is not null and cardinality(t.responsibilities)=cardinality(v.responsibilities)
      then jsonb_build_object('translatedTitle',t.title) else '{}'::jsonb end
    order by coalesce(j.published_at,'-infinity'::timestamptz) desc, j.id),'[]'::jsonb))
  into result
  from shown j join public.job_versions v on v.id=j.version_id
  join links on links.id=j.id
  left join tags on tags.job_version_id=j.version_id
  left join public.job_version_translations t on t.job_version_id=j.version_id and t.locale='zh-TW';
  return result;
end $$;

revoke all on function public.catalog_company_directory(text) from public,anon,authenticated,service_role;
grant execute on function public.catalog_company_directory(text) to anon,authenticated;
