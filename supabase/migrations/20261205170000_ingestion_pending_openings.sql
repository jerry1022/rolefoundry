-- A bounded cross-batch editorial read. Existing review RPCs retain decision authority.
create index review_items_pending_latest_lookup
  on public.review_items(source_record_id, batch_id)
  where state = 'pending';

create function public.ingestion_pending_openings(
  p_source uuid, p_location text, p_clear_only boolean, p_cursor text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_sequence bigint;
  v_position integer;
begin
  perform public.ingestion_admin_lock();
  if p_location is null or length(p_location) > 120 or p_clear_only is null then
    raise exception 'RF_INVALID_INPUT';
  end if;
  if p_cursor is not null then
    if length(p_cursor) > 24 or p_cursor !~ '^[1-9][0-9]{0,18}:[1-9][0-9]{0,2}$' then
      raise exception 'RF_INVALID_INPUT';
    end if;
    if split_part(p_cursor, ':', 1)::numeric > 9223372036854775807 then
      raise exception 'RF_INVALID_INPUT';
    end if;
    v_sequence := split_part(p_cursor, ':', 1)::bigint;
    v_position := split_part(p_cursor, ':', 2)::integer;
  end if;

  return (
    with page as materialized (
      select r.id, b.sequence, r.position, s.id as source_id, s.name as source_name,
        b.created_at as observed_at, v.normalized->>'externalId' as external_id,
        v.normalized->'candidate'->>'title' as title,
        v.normalized->'candidate'->>'location' as location,
        flags.blocking, flags.duplicate
      from public.sources s
      join public.source_records sr on sr.source_id = s.id
      join public.import_batches b on b.id = sr.latest_batch_id and b.source_id = s.id
      join public.review_items r on r.source_record_id = sr.id and r.batch_id = b.id
      join public.ingestion_review_versions v on v.review_id = r.id and v.version = r.current_version
      cross join lateral (
        select
          exists(select 1 from jsonb_array_elements(v.normalized->'issues') i where i->'blocking' = 'true'::jsonb) blocking,
          coalesce(jsonb_array_length(v.normalized->'candidateIds'), 0) > 0 duplicate
      ) flags
      where s.kind = 'jobs' and s.status = 'active' and not s.is_demo
        and (p_source is null or s.id = p_source)
        and r.state = 'pending' and v.normalized->>'state' = 'active'
        and v.normalized->'targetId' = 'null'::jsonb and sr.target_id is null
        and not exists(select 1 from public.job_sources js where js.source_id = s.id and js.external_id = sr.external_id)
        and (p_location = '' or strpos(lower(v.normalized->'candidate'->>'location'), lower(p_location)) > 0)
        and (not p_clear_only or (not flags.blocking and not flags.duplicate))
        and (v_sequence is null or (b.sequence, -r.position) < (v_sequence, -v_position))
      order by b.sequence desc, r.position
      limit 21
    ), visible as (
      select * from page order by sequence desc, position limit 20
    )
    select jsonb_build_object(
      'data', coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'sourceId', source_id, 'sourceName', source_name,
        'observedAt', observed_at, 'externalId', external_id, 'title', title,
        'location', location, 'blocking', blocking, 'duplicate', duplicate
      ) order by sequence desc, position), '[]'::jsonb),
      'nextCursor', case when (select count(*) from page) = 21 then
        (select sequence::text || ':' || position::text from visible order by sequence, position desc limit 1)
      end
    ) from visible
  );
end $$;

revoke all on function public.ingestion_pending_openings(uuid,text,boolean,text) from public,anon,authenticated,service_role;
grant execute on function public.ingestion_pending_openings(uuid,text,boolean,text) to authenticated;
