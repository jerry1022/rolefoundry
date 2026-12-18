-- A failed retry carries no new evidence that a missing employer posting has returned.
-- Keep the time of the last negative observation and audit the failed attempt separately.
create or replace function public.catalog_employer_settle(p_id uuid,p_token uuid,p_status text) returns boolean
language plpgsql security definer set search_path='' as $$
declare target_job uuid;
begin
  if p_status is null or p_status not in ('listed','not-listed','unavailable') then raise exception 'RF_INVALID_INPUT';end if;
  perform pg_advisory_xact_lock(hashtextextended('catalog:write',0));
  update public.job_employer_checks c
  set status=case when p_status='unavailable' and c.status='not-listed' then c.status else p_status end,
    checked_at=case when p_status='unavailable' and c.status='not-listed' then c.checked_at else clock_timestamp() end,
    lease_token=null,lease_until=null,
    next_check_at=clock_timestamp()+case p_status when 'listed' then interval '24 hours' else interval '6 hours' end
  from public.job_sources l join public.sources s on s.id=l.source_id
  where c.source_link_id=p_id and c.lease_token=p_token and c.lease_until>clock_timestamp()
    and l.id=c.source_link_id and l.original_url=c.source_url and l.freshness<>'closed'
    and s.status='active' and not s.is_demo and public.catalog_valid_link(s.id,l.original_url)
    and exists(select 1 from public.jobs j join public.job_versions v on v.job_id=j.id and v.version=j.current_version
      where j.id=l.job_id and s.permitted_fields @> public.catalog_required_fields(v.id)) and public.catalog_job_visible(l.job_id)
  returning l.job_id into target_job;
  if not found then return false;end if;
  perform public.catalog_touch(null,'employer.observed.'||p_status,target_job);
  return true;
end $$;
