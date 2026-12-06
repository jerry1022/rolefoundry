-- Keep the original preview intact and show any job published for the same source record.
create or replace function public.ingestion_review_json(p_review uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'id', r.id, 'revision', r.revision, 'state', r.state,
    'normalized', v.normalized, 'previewId', v.id, 'previewVersion', v.version,
    'sourceId', b.source_id, 'kind', s.kind,
    'targetCurrent', coalesce(public.ingestion_review_target_current(r.id), false),
    'sourceCurrent', v.source_fingerprint = public.ingestion_source_json(b.source_id)->>'fingerprint'
      and public.ingestion_source_json(b.source_id)->>'status' = 'active',
    'dictionaryCurrent', v.dictionary_version = public.dictionary_current_version(),
    'sourceLatest', exists (
      select 1 from public.source_records sr where sr.id = r.source_record_id and sr.latest_batch_id = r.batch_id
    ),
    'linkedPublishedJobId', case when s.kind = 'jobs' then (
      select js.job_id
      from public.job_sources js
      where js.source_id = b.source_id
        and js.external_id = v.normalized->>'externalId'
        and public.catalog_job_visible(js.job_id)
    ) end,
    'publication', (
      select jsonb_build_object('id', id, 'decision', decision, 'resourceId', resource_id, 'versionId', version_id, 'createdAt', created_at)
      from public.ingestion_publications where review_id = r.id
    )
  )
  from public.review_items r
  join public.import_batches b on b.id = r.batch_id
  join public.sources s on s.id = b.source_id
  join public.ingestion_review_versions v on v.review_id = r.id and v.version = r.current_version
  where r.id = p_review
$$;
