-- Include per-source totals from the same authorized snapshot as the queue facets.
create or replace function public.ingestion_pending_openings(
  p_source uuid, p_location text, p_clear_only boolean, p_cursor text, p_skill text, p_order text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_sequence bigint;
  v_position integer;
  v_cursor text;
  v_priority integer := 0;
begin
  perform public.ingestion_admin_lock();
  if p_location is null or length(p_location) > 120 or p_clear_only is null
    or p_order is null or p_order not in ('newest', 'oldest', 'ready')
    or (p_skill is not null and p_skill !~ '^[a-z0-9][a-z0-9._-]{0,63}$') then
    raise exception 'RF_INVALID_INPUT';
  end if;
  if p_cursor is not null then
    v_cursor := p_cursor;
    if p_order = 'oldest' and p_cursor ~ '^oldest:[1-9]' then
      v_cursor := substr(p_cursor, 8);
    elsif p_order = 'ready' and p_cursor ~ '^ready:[01]:[1-9]' then
      v_priority := split_part(p_cursor, ':', 2)::integer;
      v_cursor := substr(p_cursor, 9);
    elsif p_order <> 'newest' then
      raise exception 'RF_INVALID_INPUT';
    end if;
    if length(v_cursor) > 24 or v_cursor !~ '^[1-9][0-9]{0,18}:[1-9][0-9]{0,2}$' then
      raise exception 'RF_INVALID_INPUT';
    end if;
    if split_part(v_cursor, ':', 1)::numeric > 9223372036854775807 then
      raise exception 'RF_INVALID_INPUT';
    end if;
    v_sequence := split_part(v_cursor, ':', 1)::bigint;
    if p_order = 'oldest' then v_sequence := -v_sequence; end if;
    v_position := split_part(v_cursor, ':', 2)::integer;
  end if;

  return (
    with filtered as materialized (
      select r.id, b.sequence, r.position, s.id as source_id, s.name as source_name,
        b.created_at as observed_at, v.normalized->>'externalId' as external_id,
        v.normalized#>>'{candidate,title}' as title,
        v.normalized#>>'{candidate,location}' as location,
        flags.blocking, flags.duplicate, tags.skill_ids,
        case when p_order = 'ready' and not flags.blocking and not flags.duplicate then 1 else 0 end as sort_priority,
        case when p_order = 'oldest' then -b.sequence else b.sequence end as sort_sequence
      from public.sources s
      join public.source_records sr on sr.source_id = s.id
      join public.import_batches b on b.id = sr.latest_batch_id and b.source_id = s.id
      join public.review_items r on r.source_record_id = sr.id and r.batch_id = b.id
      join public.ingestion_review_versions v on v.review_id = r.id and v.version = r.current_version
      cross join lateral (
        select
          exists(select 1 from jsonb_array_elements(v.normalized->'issues') i where i->'blocking' = 'true'::jsonb) blocking,
          (coalesce(jsonb_array_length(v.normalized->'candidateIds'), 0) > 0
            or exists (
              select 1 from public.job_sources published_source
              join public.jobs published_job on published_job.id = published_source.job_id
              join public.sources published_origin on published_origin.id = published_source.source_id
              where not published_origin.is_demo and published_job.status = 'published'
                and split_part(published_source.original_url, '?', 1) =
                    split_part(sr.original_url, '?', 1)
            )) duplicate
      ) flags
      cross join lateral (
        select case when p_skill is null and p_cursor is not null then array[]::text[] else array(
          select distinct skill.id
          from jsonb_path_query(v.normalized, '$.candidate.requirements[*] ? (@.priority == "mandatory").skills[*]') as tag(value)
          join public.skills skill on skill.id = (tag.value #>> '{}') and skill.status = 'active'
        ) end as skill_ids
      ) tags
      where s.kind = 'jobs' and s.status = 'active' and not s.is_demo
        and (p_source is null or s.id = p_source)
        and r.state = 'pending' and v.normalized->>'state' = 'active'
        and v.normalized->'targetId' = 'null'::jsonb and sr.target_id is null
        and not exists(select 1 from public.job_sources js where js.source_id = s.id and js.external_id = sr.external_id)
        and (p_location = '' or public.catalog_location_matches(v.normalized#>>'{candidate,location}', p_location))
        and (not p_clear_only or (not flags.blocking and not flags.duplicate))
        and (p_skill is null or p_skill = any(tags.skill_ids))
    ), page as materialized (
      select * from filtered
      where v_sequence is null or (sort_priority, sort_sequence, -position) < (v_priority, v_sequence, -v_position)
      order by sort_priority desc, sort_sequence desc, position limit 21
    ), visible as (
      select * from page order by sort_priority desc, sort_sequence desc, position limit 20
    )
    select jsonb_build_object(
      'data', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'sourceId', source_id, 'sourceName', source_name,
        'observedAt', observed_at, 'externalId', external_id, 'title', title,
        'location', location, 'blocking', blocking, 'duplicate', duplicate
      ) order by sort_priority desc, sort_sequence desc, position) from visible), '[]'::jsonb),
      'nextCursor', case when (select count(*) from page) = 21 then
        (select (case p_order when 'oldest' then 'oldest:' when 'ready' then 'ready:' || sort_priority::text || ':' else '' end)
          || sequence::text || ':' || position::text
          from visible order by sort_priority, sort_sequence, position desc limit 1)
      end,
      'facets', case when p_cursor is null then (
        select jsonb_build_object(
          'total', count(*),
          'clear', count(*) filter (where not blocking and not duplicate),
          'sourceCounts', jsonb_build_object(
            'complete', count(distinct source_id) <= 20,
            'entries', coalesce((
              select jsonb_agg(jsonb_build_object('sourceId', source_id, 'total', total, 'clear', clear)
                order by clear desc, total desc, source_id)
              from (
                select source_id, count(*) total, count(*) filter (where not blocking and not duplicate) clear
                from filtered group by source_id order by clear desc, total desc, source_id limit 20
              ) source_totals
            ), '[]'::jsonb)
          ),
          'locations', coalesce((
            select jsonb_agg(jsonb_build_object('location', location, 'count', n) order by n desc, location)
            from (
              select min(btrim(posted.label) collate pg_catalog."C") location, count(distinct f.id) n
              from filtered f
              cross join lateral regexp_split_to_table(f.location, '[;；]') posted(label)
              where length(btrim(posted.label)) between 1 and 120
              group by lower(normalize(btrim(posted.label), NFKC))
              order by n desc, location limit 6
            ) locations
          ), '[]'::jsonb),
          'skills', coalesce((
            select jsonb_agg(jsonb_build_object(
              'id', skill.id, 'nameEn', skill.name_en, 'nameZhTw', skill.name_zh_tw, 'count', counts.n
            ) order by counts.n desc, skill.id)
            from (
              select tag.id, count(*) n
              from filtered f cross join lateral unnest(f.skill_ids) tag(id)
              group by tag.id order by n desc, tag.id limit 6
            ) counts
            join public.skills skill on skill.id = counts.id
          ), '[]'::jsonb)
        ) from filtered
      ) end
    )
  );
end $$;
