-- Local fixture stack only. Keep the count independent of any existing data.
begin;
set local track_functions = 'all';
set local statement_timeout = '15s';

do $$
declare
  company uuid;
  policy uuid;
  result jsonb;
  newest uuid;
  n bigint;
begin
  insert into public.companies(name) values('Fixture '||gen_random_uuid()) returning id into company;
  insert into public.sources(name,publisher,authorization_basis,rights_summary,allowed_hosts,permitted_fields)
    values('Directory test','Local','Fixture','Fixture',array['jobs.test.invalid'],
    array['title','company','track','specialization','summary','requirements']) returning id into policy;

  with added as (
    insert into public.jobs(canonical_key,company_id,status,published_at)
    select company::text||i,company,'published','2299-12-31'::timestamptz-i*interval '1 minute'
      from generate_series(1,301) i returning id
  ), versions as (
    insert into public.job_versions(job_id,version,company_name,title,track,specialization,summary,responsibilities,conditions)
    select id,1,'Fixture','Role','Engineering & data','data-engineering','Fixture','{}',
      '{"workAuthorization":null,"education":null,"experienceYears":null}' from added
    returning id,job_id
  )
  insert into public.job_sources(job_id,source_id,external_id,original_url)
    select job_id,policy,id::text,'https://jobs.test.invalid/'||id from versions;

  select id into newest from public.jobs where company_id=company order by published_at desc limit 1;
  result := public.catalog_company_directory();
  if (result->>'partial')::boolean is not true or jsonb_array_length(result->'data') is distinct from 300
     or (result#>>'{data,0,id}')::uuid is distinct from newest
     or (select count(distinct j->>'id') from jsonb_array_elements(result->'data') j) <> 300 then
    raise exception 'Expected a 300-job partial snapshot with newest job first';
  end if;

  select calls into n from pg_stat_xact_user_functions
  where funcid='public.catalog_job_json(uuid)'::regprocedure;
  if coalesce(n,0)<>0 then raise exception 'Directory rendered full jobs % times',n; end if;
end $$;
rollback;
