create function public.application_search(p_before bigint, p_q text, p_stage text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid := public.application_private_lock();
  result jsonb;
  last_sequence text;
begin
  if (p_before is not null and p_before < 1)
    or (p_q is not null and not public.application_text(p_q, 200, false))
    or (p_stage is not null and p_stage not in ('Saved', 'Applied', 'Interview', 'Offer', 'Closed'))
  then
    raise exception 'RF_INVALID_INPUT';
  end if;

  with candidates as materialized (
    select a.id, a.sequence
    from public.applications a
    where a.user_id = owner_id
      and (p_before is null or a.sequence < p_before)
      and (p_stage is null or a.stage = p_stage)
      and not exists (
        select 1
        from regexp_split_to_table(lower(normalize(btrim(coalesce(p_q, '')), NFKC)), '\s+') term
        where term <> ''
          and strpos(lower(normalize((a.job_snapshot->>'title') || ' ' || (a.job_snapshot->>'company'), NFKC)), term) = 0
      )
    order by a.sequence desc
    limit 21
  ), page as (
    select id, sequence from candidates order by sequence desc limit 20
  )
  select coalesce(jsonb_agg(public.application_json(id) order by sequence desc), '[]'::jsonb),
    case when (select count(*) from candidates) > 20 then min(sequence)::text end
  into result, last_sequence
  from page;

  return jsonb_build_object('ownerId', owner_id, 'data', result, 'lastSequence', last_sequence);
end;
$$;

revoke execute on function public.application_search(bigint, text, text) from public, anon, authenticated;
grant execute on function public.application_search(bigint, text, text) to authenticated;
