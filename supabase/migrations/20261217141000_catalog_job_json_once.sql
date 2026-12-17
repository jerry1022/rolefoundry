-- A plain subquery can be flattened, evaluating the entire previous layer
-- for each JSON field and again for each requirement. Build each layer once
-- per job so a full 50-job page fits the anonymous statement timeout.
create or replace function public.catalog_job_json_before_employer_checks(p_job uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with base as materialized (select public.catalog_job_json_base(p_job) as b)
  select case when b is null then null else b
    || jsonb_build_object('requirements', coalesce((
      select jsonb_agg(r || jsonb_build_object('skillLabelsZhTw', public.dictionary_labels_zh_at(
        array(select jsonb_array_elements_text(coalesce(r->'skills', '[]'::jsonb))), (b->>'dictionaryVersion')::bigint)) order by n)
      from jsonb_array_elements(coalesce(b->'requirements', '[]'::jsonb)) with ordinality as item(r, n)), '[]'::jsonb))
    || jsonb_build_object('translations', coalesce((
      select jsonb_object_agg(t.locale, jsonb_build_object('title', t.title, 'summary', t.summary,
        'responsibilities', to_jsonb(t.responsibilities), 'reviewedAt', t.reviewed_at))
      from public.job_version_translations t where t.job_version_id = (b->>'versionId')::uuid), '{}'::jsonb)) end
  from base
$$;

create or replace function public.catalog_job_json(p_job uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  with original as materialized (select public.catalog_job_json_before_employer_checks(p_job) j)
  select case when j is null then null else jsonb_set(j,'{sources}',coalesce((
    select jsonb_agg(item||case when c.source_link_id is null then '{}'::jsonb else
      jsonb_build_object('employerCheck',jsonb_build_object('status',c.status,'checkedAt',c.checked_at)) end order by n)
    from jsonb_array_elements(j->'sources') with ordinality s(item,n)
    left join public.job_employer_checks c on c.source_link_id=(item->>'id')::uuid and c.source_url=item->>'url'
  ),'[]'::jsonb)) end
  from original
$$;
