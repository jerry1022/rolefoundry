-- Include only the session IDs needed for private tracker navigation.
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
    'workSampleUrl',a.work_sample_url,
    'interviewLinks',jsonb_build_object(
      'inProgressId',(
        select i.id from public.interview_sessions i
        where i.application_id=a.id and i.user_id=a.user_id and i.state<>'completed'
        order by i.updated_at desc,i.id desc limit 1
      ),
      'reportId',(
        select i.id from public.interview_sessions i
        where i.application_id=a.id and i.user_id=a.user_id and i.state='completed'
        order by i.created_at desc,i.id desc limit 1
      )
    ),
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
