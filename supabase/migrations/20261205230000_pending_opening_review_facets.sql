-- Count the current editorial backlog independently of pagination.
create or replace function public.ingestion_pending_openings(
  p_source uuid, p_location text, p_clear_only boolean, p_cursor text, p_skill text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_sequence bigint;
  v_position integer;
begin
  perform public.ingestion_admin_lock();
  if p_location is null or length(p_location) > 120 or p_clear_only is null
    or (p_skill is not null and p_skill !~ '^[a-z0-9][a-z0-9._-]{0,63}$') then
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
    with filtered as materialized (
      select r.id, b.sequence, r.position, s.id as source_id, s.name as source_name,
        b.created_at as observed_at, v.normalized->>'externalId' as external_id,
        v.normalized#>>'{candidate,title}' as title,
        v.normalized#>>'{candidate,location}' as location,
        flags.blocking, flags.duplicate, tags.skill_ids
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
      where v_sequence is null or (sequence, -position) < (v_sequence, -v_position)
      order by sequence desc, position limit 21
    ), visible as (
      select * from page order by sequence desc, position limit 20
    )
    select jsonb_build_object(
      'data', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'sourceId', source_id, 'sourceName', source_name,
        'observedAt', observed_at, 'externalId', external_id, 'title', title,
        'location', location, 'blocking', blocking, 'duplicate', duplicate
      ) order by sequence desc, position) from visible), '[]'::jsonb),
      'nextCursor', case when (select count(*) from page) = 21 then
        (select sequence::text || ':' || position::text from visible order by sequence, position desc limit 1)
      end,
      'facets', case when p_cursor is null then (
        select jsonb_build_object(
          'total', count(*),
          'clear', count(*) filter (where not blocking and not duplicate),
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

revoke all on function public.ingestion_pending_openings(uuid,text,boolean,text,text)
  from public,anon,authenticated,service_role;
grant execute on function public.ingestion_pending_openings(uuid,text,boolean,text,text) to authenticated;

create or replace function public.ingestion_pending_openings(
  p_source uuid, p_location text, p_clear_only boolean, p_cursor text
) returns jsonb language sql security invoker set search_path='' as $$
  select public.ingestion_pending_openings(p_source, p_location, p_clear_only, p_cursor, null::text) - 'facets'
$$;
