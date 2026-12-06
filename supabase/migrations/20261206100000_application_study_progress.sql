-- Persist private, self-reported practice progress on one tracked application.
alter table public.applications
  add column study_budget_minutes smallint not null default 60
    check (study_budget_minutes in (30,60,90)),
  add column study_completed_exercises text[] not null default '{}'
    check (cardinality(study_completed_exercises)<=50);

create function public.application_study_update(p_id uuid,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid := public.application_private_lock();
  a public.applications%rowtype;
  exercise_key text;
  budget smallint;
  completed_exercises text[];
begin
  select * into a from public.applications where id=p_id and user_id=owner_id for update;
  if not found or a.stage='Closed' or a.job_id is null or not public.catalog_job_visible(a.job_id) then
    raise exception 'RF_NOT_FOUND';
  end if;
  budget := a.study_budget_minutes;
  completed_exercises := a.study_completed_exercises;

  if public.application_keys(p_data,array['budgetMinutes']) then
    if jsonb_typeof(p_data->'budgetMinutes') is distinct from 'number'
      or p_data->>'budgetMinutes' not in ('30','60','90') then raise exception 'RF_INVALID_INPUT'; end if;
    budget := (p_data->>'budgetMinutes')::smallint;
  elsif public.application_keys(p_data,array['exerciseKey','completed']) then
    exercise_key := p_data->>'exerciseKey';
    if jsonb_typeof(p_data->'exerciseKey') is distinct from 'string'
      or exercise_key !~ '^[0-9a-f-]{36}:[0-9]{1,3}:([0-9a-f-]{36}|practice):[a-z0-9-]{1,40}$'
      or jsonb_typeof(p_data->'completed') is distinct from 'boolean' then raise exception 'RF_INVALID_INPUT'; end if;
    if p_data->'completed' = 'true'::jsonb then
      if not (exercise_key=any(completed_exercises)) then
        completed_exercises := array_append(completed_exercises,exercise_key);
        if cardinality(completed_exercises)>50 then completed_exercises := completed_exercises[2:51]; end if;
      end if;
    else
      completed_exercises := array_remove(completed_exercises,exercise_key);
    end if;
  else
    raise exception 'RF_INVALID_INPUT';
  end if;

  if (budget,completed_exercises) is distinct from (a.study_budget_minutes,a.study_completed_exercises) then
    update public.applications set study_budget_minutes=budget,study_completed_exercises=completed_exercises
      where id=p_id and user_id=owner_id;
  end if;
  return public.application_json(p_id);
end $$;
revoke all on function public.application_study_update(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.application_study_update(uuid,jsonb) to authenticated,service_role;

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
    'studyProgress',jsonb_build_object(
      'budgetMinutes',a.study_budget_minutes,
      'completedExercises',a.study_completed_exercises
    ),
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

alter function public.account_export_snapshot(uuid) rename to account_export_snapshot_before_application_study;
create function public.account_export_snapshot(u uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare payload jsonb; study jsonb;
begin
  payload := public.account_export_snapshot_before_application_study(u);
  select coalesce(jsonb_agg(jsonb_build_object(
    'applicationId',a.id,'budgetMinutes',a.study_budget_minutes,'completedExercises',a.study_completed_exercises
  ) order by a.id),'[]'::jsonb) into study
  from public.applications a where a.user_id=u
    and (a.study_budget_minutes<>60 or cardinality(a.study_completed_exercises)>0);
  return jsonb_set(payload,'{data,applicationStudyProgress}',study);
end $$;
revoke all on function public.account_export_snapshot(uuid),public.account_export_snapshot_before_application_study(uuid) from public,anon,authenticated;
grant execute on function public.account_export_snapshot(uuid) to service_role;
