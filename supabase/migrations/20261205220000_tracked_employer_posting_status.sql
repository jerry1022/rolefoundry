-- Attach observations to owner-authorized reads without changing saved snapshots.
create function public.catalog_tracked_employer_check(p_job uuid,p_url text,p_source uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('status',c.status,'checkedAt',c.checked_at)
  from public.job_sources l
  join public.job_employer_checks c on c.source_link_id=l.id and c.source_url=l.original_url
  join public.sources s on s.id=l.source_id
  join public.jobs j on j.id=l.job_id
  join public.job_versions v on v.job_id=j.id and v.version=j.current_version
  where l.job_id=p_job and l.original_url=p_url and (p_source is null or l.id=p_source)
    and not s.is_demo and s.status='active' and l.freshness<>'closed'
    and s.permitted_fields @> public.catalog_required_fields(v.id)
    and public.catalog_valid_link(s.id,l.original_url) and public.catalog_job_visible(j.id)
  order by c.checked_at desc nulls last,l.id limit 1
$$;
revoke all on function public.catalog_tracked_employer_check(uuid,text,uuid)
  from public,anon,authenticated,service_role;

create or replace function public.catalog_bookmark_json(p_user uuid,p_job uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'jobId',b.job_id,'versionId',b.job_version_id,'title',b.title_snapshot,'company',b.company_snapshot,
    'sourceUrl',b.source_url_snapshot,'savedAt',b.created_at,'available',public.catalog_job_visible(b.job_id)
  ) || coalesce((select jsonb_build_object('employerCheck',e.value)
    from public.catalog_tracked_employer_check(b.job_id,b.source_url_snapshot) as e(value)
    where e.value is not null),'{}'::jsonb)
  from public.bookmarks b where b.user_id=p_user and b.job_id=p_job
$$;

create or replace function public.application_json(p_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'id',a.id,'ownerId',a.user_id,'revision',a.revision,'cycle',a.cycle,
    'targetKind',case when a.job_snapshot->>'targetKind'='external' then 'external' else 'catalog' end,
    'externalUrl',a.job_snapshot->'externalUrl',
    'jobId',case when a.job_snapshot->>'targetKind'='external' then null else a.job_key end,
    'jobVersionId',a.job_snapshot->'jobVersionId','title',a.job_snapshot->'title','company',a.job_snapshot->'company',
    'available',public.catalog_job_visible(a.job_id),
    'sources',(
      select coalesce(jsonb_agg(s.value || jsonb_build_object(
        'available',public.catalog_tracking_source_current((s.value->>'id')::uuid,s.value->>'url')
      ) || coalesce((select jsonb_build_object('employerCheck',e.value)
        from public.catalog_tracked_employer_check(a.job_id,s.value->>'url',(s.value->>'id')::uuid) as e(value)
        where e.value is not null),'{}'::jsonb) order by s.position),'[]'::jsonb)
      from jsonb_array_elements(a.job_snapshot->'sources') with ordinality as s(value,position)
    ),
    'stage',a.stage,'note',a.note,'confirmationReference',a.confirmation_reference,
    'resume',public.resume_tracking_reference(a.resume_version_id,a.user_id),
    'followUps',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'id',f.id,'title',f.title,'dueAt',f.due_at,'completed',f.completed,'createdAt',f.created_at
      ) order by f.completed,f.due_at,f.id),'[]'::jsonb)
      from public.follow_up_tasks f where f.application_id=a.id
    ),
    'createdAt',a.created_at,'updatedAt',a.updated_at
  ) from public.applications a where a.id=p_id
$$;
