create table public.job_source_reports (
  reporter_id uuid not null references public.profiles(user_id) on delete cascade,
  source_link_id uuid not null references public.job_sources(id) on delete cascade,
  source_url text not null,
  reason text not null check(reason in ('link-broken','posting-closed','details-mismatch')),
  submitted_at timestamptz not null default clock_timestamp(),
  reviewed_at timestamptz,
  primary key(reporter_id,source_link_id)
);
create index job_source_reports_pending on public.job_source_reports(source_link_id,submitted_at)
  where reviewed_at is null;
alter table public.job_source_reports enable row level security;
revoke all on public.job_source_reports from public,anon,authenticated,service_role;

create function public.catalog_report_source(p_job uuid,p_source uuid,p_reason text) returns text
language plpgsql security definer set search_path='' as $$
declare reporter uuid:=public.identity_require_user(); observed_url text;
begin
  if p_reason is null or p_reason not in ('link-broken','posting-closed','details-mismatch')
  then raise exception 'RF_INVALID_INPUT'; end if;
  perform pg_advisory_xact_lock(hashtextextended('catalog:report:'||reporter::text,0));
  perform public.identity_require_user();
  select l.original_url into observed_url
  from public.job_sources l
  join public.sources s on s.id=l.source_id
  join public.jobs j on j.id=l.job_id
  join public.job_versions v on v.job_id=j.id and v.version=j.current_version
  where l.id=p_source and l.job_id=p_job and l.freshness<>'closed'
    and not s.is_demo and s.status='active' and public.catalog_valid_link(s.id,l.original_url)
    and s.permitted_fields @> public.catalog_required_fields(v.id)
    and public.catalog_job_visible(j.id);
  if not found then raise exception 'RF_NOT_FOUND'; end if;
  if exists(select 1 from public.job_source_reports r
    where r.reporter_id=reporter and r.source_link_id=p_source and r.source_url=observed_url)
  then return 'already-reported'; end if;
  if (select count(*) from public.job_source_reports r
    where r.reporter_id=reporter and r.submitted_at>=now()-interval '24 hours')>=10
  then raise exception 'RF_JOB_REPORT_LIMIT'; end if;
  insert into public.job_source_reports (reporter_id,source_link_id,source_url,reason)
    values(reporter,p_source,observed_url,p_reason)
  on conflict on constraint job_source_reports_pkey do update set
    source_url=excluded.source_url,reason=excluded.reason,submitted_at=clock_timestamp(),reviewed_at=null;
  return 'received';
end $$;

create function public.catalog_source_report_queue() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform public.identity_require_admin();
  return (
    with grouped as (
      select r.source_link_id,l.job_id,v.title,v.company_name,s.name,s.publisher,
        l.original_url,l.freshness,l.last_validated_at,c.status as employer_status,
        c.checked_at as employer_checked_at,max(r.submitted_at) as latest,
        count(*) filter(where r.reason='link-broken') as broken,
        count(*) filter(where r.reason='posting-closed') as closed,
        count(*) filter(where r.reason='details-mismatch') as mismatch
      from public.job_source_reports r
      join public.job_sources l on l.id=r.source_link_id and l.original_url=r.source_url
      join public.sources s on s.id=l.source_id
      join public.jobs j on j.id=l.job_id
      join public.job_versions v on v.job_id=j.id and v.version=j.current_version
      left join public.job_employer_checks c on c.source_link_id=l.id and c.source_url=l.original_url
      where r.reviewed_at is null
      group by r.source_link_id,l.job_id,v.title,v.company_name,s.name,s.publisher,
        l.original_url,l.freshness,l.last_validated_at,c.status,c.checked_at
      order by latest desc,r.source_link_id
      limit 30
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'sourceId',g.source_link_id,'jobId',g.job_id,'title',g.title,'company',g.company_name,
      'sourceName',g.name,'publisher',g.publisher,'url',g.original_url,'freshness',g.freshness,
      'lastValidatedAt',g.last_validated_at,'latestReportAt',g.latest,
      'employerCheck',case when g.employer_status is not null
        then jsonb_build_object('status',g.employer_status,'checkedAt',g.employer_checked_at) end,
      'counts',jsonb_build_object('link-broken',g.broken,'posting-closed',g.closed,'details-mismatch',g.mismatch)
    ) order by g.latest desc,g.source_link_id),'[]'::jsonb) from grouped g
  );
end $$;

create function public.catalog_review_source_reports(p_source uuid,p_latest timestamptz) returns boolean
language plpgsql security definer set search_path='' as $$
declare reviewer uuid:=public.identity_require_admin(); target_job uuid; target_url text;
begin
  select l.job_id,r.source_url into target_job,target_url
  from public.job_source_reports r join public.job_sources l on l.id=r.source_link_id
  where r.source_link_id=p_source and r.submitted_at=p_latest and l.original_url=r.source_url
  limit 1;
  if not found then return false; end if;
  update public.job_source_reports r set reviewed_at=clock_timestamp()
  where r.source_link_id=p_source and r.submitted_at<=p_latest and r.reviewed_at is null
    and r.source_url=target_url;
  if not found then return false; end if;
  insert into public.catalog_audit(actor_id,action,resource_id)
    values(reviewer,'source.reports_reviewed',target_job);
  return true;
end $$;

revoke all on function public.catalog_report_source(uuid,uuid,text),
  public.catalog_source_report_queue(),public.catalog_review_source_reports(uuid,timestamptz)
  from public,anon,authenticated,service_role;
grant execute on function public.catalog_report_source(uuid,uuid,text),
  public.catalog_source_report_queue(),public.catalog_review_source_reports(uuid,timestamptz)
  to authenticated;
