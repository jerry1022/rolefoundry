-- Operators enroll individual reviewed editorial links. A job edit requires a
-- new review. Removing the associated employer check also stops page refresh.
create table public.job_direct_page_checks(
  source_link_id uuid primary key references public.job_employer_checks(source_link_id) on delete cascade,
  version_id uuid not null references public.job_versions(id) on delete cascade,
  source_url text not null,
  next_check_at timestamptz not null default clock_timestamp(),
  attempted_at timestamptz,
  outcome text check (outcome in ('confirmed','mismatch','unavailable')),
  lease_token uuid,
  lease_until timestamptz,
  leased_attempt timestamptz
);
alter table public.job_direct_page_checks enable row level security;
revoke all on public.job_direct_page_checks from public,anon,authenticated,service_role;

-- Both claim and settlement consult current public visibility and the original
-- URL. Feed-managed and syndicated links must retain their own validation path.
create view public.catalog_direct_page_candidates with (security_invoker=true) as
select l.id as source_link_id, l.original_url as source_url, l.last_attempt_at, j.id as job_id,
  v.id as version_id,v.company_name,v.title,v.location,c.provider,c.board,c.posting_id
from public.job_sources l
join public.job_employer_checks c on c.source_link_id=l.id and c.source_url=l.original_url
join public.sources s on s.id=l.source_id and not s.is_demo and s.status='active' and s.kind='jobs'
join public.jobs j on j.id=l.job_id and j.status='published'
join public.job_versions v on v.job_id=j.id and v.version=j.current_version
where c.status='listed' and c.checked_at between now()-interval '168 hours' and now()
  and l.freshness='current' and v.location is not null and btrim(v.location)<>''
  and public.catalog_valid_link(s.id,l.original_url) and public.catalog_job_visible(j.id)
  and s.permitted_fields @> public.catalog_required_fields(v.id)
  and not exists(select 1 from public.ingestion_feed_settings f where f.source_id=s.id and f.enabled)
  and l.original_url=case c.provider
    when 'greenhouse' then 'https://job-boards.greenhouse.io/'||c.board||'/jobs/'||c.posting_id
    when 'ashby' then 'https://jobs.ashbyhq.com/'||c.board||'/'||c.posting_id
  end;
revoke all on public.catalog_direct_page_candidates from public,anon,authenticated,service_role;

create function public.catalog_direct_page_claim() returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  candidate public.catalog_direct_page_candidates%rowtype;
  token uuid := gen_random_uuid();
begin
  select v.* into candidate from public.job_direct_page_checks d
    join public.catalog_direct_page_candidates v using(source_link_id,version_id,source_url)
    where d.next_check_at<=clock_timestamp() and (d.lease_until is null or d.lease_until<=clock_timestamp())
    order by d.next_check_at,d.source_link_id limit 1 for update of d skip locked;
  if not found then return null; end if;
  update public.job_direct_page_checks set lease_token=token,lease_until=clock_timestamp()+interval '30 seconds',
    leased_attempt=candidate.last_attempt_at where source_link_id=candidate.source_link_id;
  return jsonb_build_object('id',candidate.source_link_id,'token',token,'url',candidate.source_url,
    'title',candidate.title,'company',candidate.company_name,'location',candidate.location,
    'posting',jsonb_build_object('provider',candidate.provider,'board',candidate.board,'postingId',candidate.posting_id));
end $$;

create function public.catalog_direct_page_settle(p_id uuid,p_token uuid,p_outcome text) returns boolean
language plpgsql security definer set search_path='' as $$
declare
  target uuid;
  observed timestamptz;
begin
  if p_outcome is null or p_outcome not in ('confirmed','mismatch','unavailable') then
    raise exception 'RF_INVALID_INPUT';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('catalog:write',0));
  observed:=clock_timestamp();
  update public.job_direct_page_checks d
    set lease_token=null,lease_until=null,leased_attempt=null,outcome=p_outcome,attempted_at=observed,
      next_check_at=observed+case p_outcome when 'confirmed' then interval '72 hours'
        when 'mismatch' then interval '24 hours' else interval '12 hours' end
    from public.catalog_direct_page_candidates v
    where d.source_link_id=p_id and d.lease_token=p_token and d.lease_until>observed
      and v.source_link_id=d.source_link_id and v.source_url=d.source_url and v.version_id=d.version_id
      and v.last_attempt_at=d.leased_attempt
    returning v.job_id into target;
  if not found then return false; end if;
  if p_outcome='confirmed' then
    update public.job_sources set last_attempt_at=observed,last_seen_at=observed,last_validated_at=observed
      where id=p_id;
    perform public.catalog_touch(null,'source.observed.confirmed_active',target);
  else
    insert into public.catalog_audit(action,resource_id) values('source.page.'||p_outcome,target);
  end if;
  return true;
end $$;
revoke all on function public.catalog_direct_page_claim(), public.catalog_direct_page_settle(uuid,uuid,text)
  from public,anon,authenticated,service_role;
grant execute on function public.catalog_direct_page_claim(), public.catalog_direct_page_settle(uuid,uuid,text)
  to service_role;
