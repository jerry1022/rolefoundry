-- Run with psql -v ON_ERROR_STOP=1 on a migrated local fixture DB only.
-- Count calls instead of using a wall-clock limit that varies across machines.
begin;
set local track_functions = 'all';

-- Use a non-inlineable base function with two requirements, even on an empty DB.
-- The two real enrichment functions must reuse their inputs for every field.
create or replace function public.catalog_job_json_base(p_job uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'id', p_job, 'versionId', p_job, 'dictionaryVersion', 0,
    'requirements', '[{"skills":[]},{"skills":[]}]'::jsonb,
    'sources', '[]'::jsonb
  )
$$;

do $$
declare
  page jsonb;
  layer regprocedure;
  n bigint;
begin
  select jsonb_agg(public.catalog_job_json(id))
  into page from (select gen_random_uuid() id from generate_series(1, 50)) jobs;
  if jsonb_array_length(page) is distinct from 50 or exists (
    select from jsonb_array_elements(page) job
    where job->'requirements' is distinct from
      '[{"skills":[],"skillLabelsZhTw":{}},{"skills":[],"skillLabelsZhTw":{}}]'::jsonb
      or job->'sources' is distinct from '[]'::jsonb
      or job->'translations' is distinct from '{}'::jsonb
  ) then raise exception 'Invalid enriched catalog page'; end if;

  foreach layer in array array[
    'public.catalog_job_json_base(uuid)'::regprocedure,
    'public.catalog_job_json_before_employer_checks(uuid)'::regprocedure
  ] loop
    select calls into n from pg_stat_xact_user_functions where funcid=layer;
    if n is distinct from 50 then
      raise exception 'Expected 50 calls to %, got %', layer, n;
    end if;
  end loop;
end $$;
rollback;
