-- Store an optional owner-written work sample reference for one application cycle.
alter table public.applications add column work_sample_url text
  check (public.application_external_url(work_sample_url));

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

create or replace function public.application_edit(p_id uuid, p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid := public.application_private_lock();
  a public.applications%rowtype;
  resume_id uuid;
  sample_url text;
begin
  if jsonb_typeof(p_data) is distinct from 'object' then raise exception 'RF_INVALID_INPUT'; end if;
  if not public.application_keys(p_data - 'workSampleUrl',
      array['expectedRevision','stage','note','resumeVersionId','confirmationReference'])
    or jsonb_typeof(p_data->'expectedRevision') is distinct from 'number'
    or jsonb_typeof(p_data->'stage') is distinct from 'string'
    or jsonb_typeof(p_data->'note') is distinct from 'string'
    or not public.application_text(p_data->>'note',4000)
    or coalesce(p_data->>'stage','') not in ('Saved','Applied','Interview','Offer','Closed')
    or (p_data->'resumeVersionId' <> 'null'::jsonb and
      (jsonb_typeof(p_data->'resumeVersionId') is distinct from 'string'
        or (p_data->>'resumeVersionId') !~ '^[a-fA-F0-9-]{36}$'))
    or (p_data->'confirmationReference' <> 'null'::jsonb and
      (jsonb_typeof(p_data->'confirmationReference') is distinct from 'string'
        or not public.application_text(p_data->>'confirmationReference',300)))
    or (p_data ? 'workSampleUrl' and p_data->'workSampleUrl' <> 'null'::jsonb and
      (jsonb_typeof(p_data->'workSampleUrl') is distinct from 'string'
        or not public.application_external_url(p_data->>'workSampleUrl')))
  then raise exception 'RF_INVALID_INPUT'; end if;

  resume_id := (p_data->>'resumeVersionId')::uuid;
  select * into a from public.applications where id=p_id and user_id=owner_id for update;
  if not found then raise exception 'RF_NOT_FOUND'; end if;
  if a.revision is distinct from (p_data->>'expectedRevision')::bigint then raise exception 'RF_CONFLICT'; end if;
  if a.stage='Closed' and p_data->>'stage'<>'Closed' then raise exception 'RF_CONFLICT'; end if;
  if resume_id is not null and public.resume_tracking_reference(resume_id,owner_id) is null
  then raise exception 'RF_NOT_FOUND'; end if;

  -- Older clients and unrelated edits leave the saved link untouched.
  sample_url := case when p_data ? 'workSampleUrl' then p_data->>'workSampleUrl' else a.work_sample_url end;
  if (a.stage,a.note,a.resume_version_id,a.confirmation_reference,a.work_sample_url)
    is not distinct from (p_data->>'stage',p_data->>'note',resume_id,p_data->>'confirmationReference',sample_url)
  then return public.application_json(p_id); end if;
  perform public.application_manual_limit(p_id);
  update public.applications
    set stage=p_data->>'stage', note=p_data->>'note', resume_version_id=resume_id,
      confirmation_reference=p_data->>'confirmationReference', work_sample_url=sample_url,
      revision=revision+1, updated_at=clock_timestamp()
  where id=p_id;
  perform public.application_event(p_id,case when a.stage<>p_data->>'stage' then 'stage' else 'edited' end,a.stage);
  return public.application_json(p_id);
exception when invalid_text_representation or numeric_value_out_of_range then
  raise exception 'RF_INVALID_INPUT';
end $$;
