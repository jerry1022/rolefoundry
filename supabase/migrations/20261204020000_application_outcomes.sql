-- Owner-reported attribution; current resume selection is never assumed to be the submitted version.
create table public.application_outcome_attribution (
 application_id uuid primary key references public.applications(id) on delete cascade,
 user_id uuid not null references public.profiles(user_id) on delete cascade,
 revision integer not null default 1 check(revision>0),
 channel text not null check(channel in ('unknown','company','job-board','referral','recruiter','event','other')),
 reply text not null check(reply in ('unknown','received','not-yet')),
 resume_version_id uuid references public.resume_versions(id) on delete set null,
 updated_at timestamptz not null default clock_timestamp()
);
alter table public.application_outcome_attribution enable row level security;
revoke all on public.application_outcome_attribution from public,anon,authenticated;
create function public.application_outcome_rows(u uuid) returns jsonb language sql stable security definer set search_path='' as $$
 with applied as (
  select distinct on(e.application_id) e.application_id,e.id,e.created_at from public.application_events e
  join public.applications a on a.id=e.application_id where a.user_id=u and e.kind='stage' and e.stage='Applied' order by e.application_id,e.id
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'title',a.job_snapshot->>'title','company',a.job_snapshot->>'company','cycle',a.cycle,
 'appliedAt',p.created_at,'interview',exists(select 1 from public.application_events e where e.application_id=a.id and e.id>p.id and e.kind='stage' and e.stage='Interview'),
 'offer',exists(select 1 from public.application_events e where e.application_id=a.id and e.id>p.id and e.kind='stage' and e.stage='Offer'),
 'attribution',jsonb_build_object('expectedRevision',coalesce(t.revision,0),'channel',coalesce(t.channel,'unknown'),'reply',coalesce(t.reply,'unknown'),
 'resumeVersionId',case when d.deleted_at is null then v.id else null end),
 'resume',case when v.id is not null and d.deleted_at is null then jsonb_build_object('id',v.id,'version',v.version,'filename',d.filename) else null end)
 order by a.sequence desc),'[]'::jsonb)
 from public.applications a left join applied p on p.application_id=a.id left join public.application_outcome_attribution t on t.application_id=a.id
 left join public.resume_versions v on v.id=t.resume_version_id left join public.resume_documents d on d.id=v.document_id and d.user_id=u where a.user_id=u
$$;
create function public.application_outcomes() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();begin return jsonb_build_object('ownerId',u,'data',public.application_outcome_rows(u));end $$;
create function public.application_outcome_edit(p_id uuid,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();v_revision integer;v_resume uuid;begin
 if not exists(select 1 from public.applications where id=p_id and user_id=u) then raise exception 'RF_NOT_FOUND';end if;
 if not public.application_keys(p_data,array['expectedRevision','channel','reply','resumeVersionId'])
 or jsonb_typeof(p_data->'expectedRevision') is distinct from 'number'
 or jsonb_typeof(p_data->'channel') is distinct from 'string' or p_data->>'channel' not in ('unknown','company','job-board','referral','recruiter','event','other')
 or jsonb_typeof(p_data->'reply') is distinct from 'string' or p_data->>'reply' not in ('unknown','received','not-yet')
 or jsonb_typeof(p_data->'resumeVersionId') not in ('string','null') then raise exception 'RF_INVALID_INPUT';end if;
 select revision into v_revision from public.application_outcome_attribution where application_id=p_id;
 if p_data->'expectedRevision'<>to_jsonb(coalesce(v_revision,0)) then raise exception 'RF_CONFLICT';end if;
 if p_data->>'resumeVersionId' is not null then
  begin v_resume:=(p_data->>'resumeVersionId')::uuid;exception when invalid_text_representation then raise exception 'RF_INVALID_INPUT';end;
  perform public.resume_version_find(v_resume);
 end if;
 insert into public.application_outcome_attribution(application_id,user_id,channel,reply,resume_version_id) values(p_id,u,p_data->>'channel',p_data->>'reply',v_resume)
 on conflict(application_id) do update set channel=excluded.channel,reply=excluded.reply,resume_version_id=excluded.resume_version_id,revision=application_outcome_attribution.revision+1,updated_at=clock_timestamp();
 return public.application_outcomes();
end $$;
alter function public.account_export_snapshot(uuid) rename to account_export_snapshot_before_outcomes;
create function public.account_export_snapshot(u uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare v jsonb:=public.account_export_snapshot_before_outcomes(u);begin
 return jsonb_set(v,'{data,applicationOutcomes}',public.application_outcome_rows(u));
end $$;
revoke all on function public.application_outcome_rows(uuid),public.application_outcomes(),public.application_outcome_edit(uuid,jsonb),public.account_export_snapshot(uuid),public.account_export_snapshot_before_outcomes(uuid) from public,anon,authenticated;
grant execute on function public.application_outcomes(),public.application_outcome_edit(uuid,jsonb) to authenticated;
