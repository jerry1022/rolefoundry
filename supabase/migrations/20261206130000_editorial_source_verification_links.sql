-- Resolve editorial links against current source policy, including for older review rows.
create function public.ingestion_authorized_source_url(p_source uuid, p_kind text, p_url text)
returns text language sql stable set search_path='' as $$
  select case when
    case p_kind
      when 'jobs' then public.catalog_valid_link(p_source, p_url)
      when 'courses' then public.learning_valid_source(
        p_source, (select provider_id from public.course_source_providers where source_id = p_source), p_url
      )
      else false
    end
    then p_url end
$$;
revoke all on function public.ingestion_authorized_source_url(uuid,text,text)
  from public,anon,authenticated,service_role;

create function public.ingestion_pending_openings_with_source_urls(
  p_source uuid, p_location text, p_clear_only boolean, p_cursor text, p_skill text, p_order text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_page jsonb;
begin
  v_page := public.ingestion_pending_openings(p_source, p_location, p_clear_only, p_cursor, p_skill, p_order);
  return jsonb_set(v_page, '{data}', coalesce((
    select jsonb_agg(item.value || jsonb_build_object('sourceUrl',
      public.ingestion_authorized_source_url(b.source_id, 'jobs', v.normalized->>'url')
    ) order by item.position)
    from jsonb_array_elements(v_page->'data') with ordinality item(value, position)
    join public.review_items r on r.id = (item.value->>'id')::uuid
    join public.import_batches b on b.id = r.batch_id
    join public.ingestion_review_versions v on v.review_id = r.id and v.version = r.current_version
  ), '[]'::jsonb));
end $$;
revoke all on function public.ingestion_pending_openings_with_source_urls(uuid,text,boolean,text,text,text)
  from public,anon,authenticated,service_role;
grant execute on function public.ingestion_pending_openings_with_source_urls(uuid,text,boolean,text,text,text)
  to authenticated;

create or replace function public.ingestion_review_json(p_review uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'id', r.id, 'revision', r.revision, 'state', r.state,
    'normalized', v.normalized, 'previewId', v.id, 'previewVersion', v.version,
    'sourceId', b.source_id, 'kind', s.kind,
    'sourceUrl', public.ingestion_authorized_source_url(b.source_id, s.kind, v.normalized->>'url'),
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

notify pgrst, 'reload schema';
