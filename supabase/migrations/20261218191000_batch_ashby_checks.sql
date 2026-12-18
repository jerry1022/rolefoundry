-- Start with the oldest due link, as before. Only Ashby returns a whole board
-- for that request. Give each sibling its own independent, short-lived lease.
create function public.catalog_employer_claim_batch() returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  first_claim jsonb := public.catalog_employer_claim();
  siblings jsonb;
begin
  if first_claim is null then return '[]'::jsonb; end if;
  if first_claim #>> '{posting,provider}' <> 'ashby' then
    return jsonb_build_array(first_claim);
  end if;

  with due as (
    select c.source_link_id
    from public.job_employer_checks c
    join public.job_sources l on l.id=c.source_link_id and l.original_url=c.source_url
    join public.sources s on s.id=l.source_id and not s.is_demo and s.status='active'
    join public.jobs j on j.id=l.job_id
    join public.job_versions v on v.job_id=j.id and v.version=j.current_version
    where c.provider='ashby' and c.board=first_claim #>> '{posting,board}'
      and c.next_check_at<=clock_timestamp()
      and (c.lease_until is null or c.lease_until<=clock_timestamp())
      and l.freshness<>'closed' and public.catalog_valid_link(s.id,l.original_url)
      and s.permitted_fields @> public.catalog_required_fields(v.id)
      and public.catalog_job_visible(j.id)
    order by c.next_check_at,c.source_link_id limit 99 for update of c skip locked
  ), leased as (
    update public.job_employer_checks c
    set lease_token=gen_random_uuid(),lease_until=clock_timestamp()+interval '45 seconds'
    from due where c.source_link_id=due.source_link_id
    returning c.*
  )
  select jsonb_agg(jsonb_build_object('id',source_link_id,'token',lease_token,
    'posting',jsonb_build_object('provider',provider,'board',board,'postingId',posting_id)))
  into siblings from leased;
  return jsonb_build_array(first_claim) || coalesce(siblings,'[]'::jsonb);
end $$;

-- One round trip, with the same URL, permissions, token and expiry checks as
-- individual results. A reconfigured link can never inherit an old observation.
create function public.catalog_employer_settle_batch(p_results jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare
  result jsonb;
  completed integer := 0;
begin
  if jsonb_typeof(p_results) is distinct from 'array' then raise exception 'RF_INVALID_INPUT'; end if;
  if jsonb_array_length(p_results) not between 1 and 100 then raise exception 'RF_INVALID_INPUT'; end if;
  for result in select value from jsonb_array_elements(p_results) loop
    if public.catalog_employer_settle((result->>'id')::uuid,(result->>'token')::uuid,result->>'status') then
      completed := completed+1;
    end if;
  end loop;
  return completed;
end $$;

revoke all on function public.catalog_employer_claim_batch(),public.catalog_employer_settle_batch(jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.catalog_employer_claim_batch(),public.catalog_employer_settle_batch(jsonb)
  to service_role;
