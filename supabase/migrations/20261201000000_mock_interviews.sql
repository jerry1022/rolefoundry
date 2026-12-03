-- Private formative text interviews; no AI route or recipient is enabled by this migration.
insert into public.consent_policies(purpose,version,description) values
('interview','2026-12-01','Allow your selected engineering interview questions and submitted answers to be sent to the approved AI recipients for formative feedback. Contact details are minimized. Reports are practice suggestions, not hiring decisions or certified ability scores.');
insert into public.quota_policies(feature,effective_from,weekly_limit) values ('interview','2020-01-06T00:00:00Z',5);
create or replace function public.gateway_feature(p_purpose text) returns text language sql immutable set search_path='' as $$
 select case p_purpose when 'resume.wording' then 'resume' when 'resume.skill-extraction' then 'resume'
 when 'matching.semantic-rank' then 'matching' when 'assessment.short-answer' then 'assessment'
 when 'interview.report' then 'interview' end
$$;
create table public.interview_sessions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(user_id) on delete cascade,
 request_key text not null, locale text not null check(locale in ('en','zh-TW','ja')),
 level text not null check(level in ('junior','mid','senior')), weekly_hours numeric not null check(weekly_hours between 1 and 10),
 question_version text not null default 'engineering-v1' check(question_version='engineering-v1'),
 revision integer not null default 1, state text not null default 'active' check(state in ('active','sealed','generating','completed')),
 answers jsonb not null default '{}' check(jsonb_typeof(answers)='object' and octet_length(answers::text)<=180000),
 task_id uuid references public.identity_tasks(id) on delete set null,
 report jsonb check(report is null or (jsonb_typeof(report)='object' and octet_length(report::text)<=100000)),
 retake_of uuid references public.interview_sessions(id) on delete set null,
 attempts integer not null default 0 check(attempts between 0 and 3), lease_token uuid, lease_until timestamptz,
 error_code text, created_at timestamptz not null default clock_timestamp(),updated_at timestamptz not null default clock_timestamp(),
 unique(user_id,request_key), check((state='completed')=(report is not null))
);
create index interview_owner on public.interview_sessions(user_id,created_at desc,id desc);
create table public.interview_runs (
 id uuid primary key, session_id uuid not null references public.interview_sessions(id) on delete cascade,
 metadata jsonb, created_at timestamptz not null default clock_timestamp()
);
create function public.interview_lock() returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=public.identity_require_user(); begin
 perform pg_advisory_xact_lock(hashtextextended('identity:'||u::text,0));
 perform public.identity_require_user(); return u;
end $$;
create function public.interview_view(s public.interview_sessions) returns jsonb language sql stable set search_path='' as $$
 select to_jsonb(s)-'user_id'-'request_key'-'lease_token'-'task_id'-'question_version'
$$;
create function public.interview_list() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.interview_lock(); begin
 return coalesce((select jsonb_agg(public.interview_view(s) order by s.created_at desc,s.id desc) from public.interview_sessions s where s.user_id=u),'[]'::jsonb);
end $$;
create function public.interview_find(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.interview_lock();s public.interview_sessions%rowtype; begin
 select * into s from public.interview_sessions where id=p_id and user_id=u;
 if not found then raise exception 'RF_NOT_FOUND';end if; return public.interview_view(s);
end $$;
create function public.interview_create(p_input jsonb,p_key text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.interview_lock();s public.interview_sessions%rowtype;r uuid:=(p_input->>'retakeOf')::uuid; begin
 if p_key is null or length(p_key) not between 8 and 200 or jsonb_typeof(p_input)<>'object'
 or (p_input->>'locale') is null or (p_input->>'locale') not in ('en','zh-TW','ja')
 or (p_input->>'level') is null or (p_input->>'level') not in ('junior','mid','senior')
 or (p_input->>'weeklyHours') is null or (p_input->>'weeklyHours')::numeric not between 1 and 10 then raise exception 'RF_INVALID_INPUT';end if;
 select * into s from public.interview_sessions where user_id=u and request_key=p_key;
 if found then
  if s.locale<>p_input->>'locale' or s.level<>p_input->>'level' or s.weekly_hours<>(p_input->>'weeklyHours')::numeric or s.retake_of is distinct from r then raise exception 'RF_CONFLICT';end if;
  return public.interview_view(s);
 end if;
 if (select count(*) from public.interview_sessions where user_id=u)>=50 then raise exception 'RF_CONFLICT';end if;
 if r is not null and not exists(select 1 from public.interview_sessions where id=r and user_id=u and state='completed') then raise exception 'RF_NOT_FOUND';end if;
 insert into public.interview_sessions(user_id,request_key,locale,level,weekly_hours,retake_of)
 values(u,p_key,p_input->>'locale',p_input->>'level',(p_input->>'weeklyHours')::numeric,r) returning * into s;
 return public.interview_view(s);
end $$;
create function public.interview_save(p_id uuid,p_revision integer,p_answers jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.interview_lock();s public.interview_sessions%rowtype; begin
 if p_answers is null or jsonb_typeof(p_answers)<>'object' or octet_length(p_answers::text)>180000 then raise exception 'RF_INVALID_INPUT';end if;
 if exists(select 1 from jsonb_each(p_answers) e where e.key !~ '^(project|retrieval|evaluation|safety|collaboration)(-followup)?$' or jsonb_typeof(e.value)<>'string' or length(e.value#>>'{}')>4000) then raise exception 'RF_INVALID_INPUT';end if;
 select * into s from public.interview_sessions where id=p_id and user_id=u for update;
 if not found then raise exception 'RF_NOT_FOUND';end if;
 if s.state<>'active' or s.revision is distinct from p_revision then raise exception 'RF_CONFLICT';end if;
 update public.interview_sessions set answers=p_answers,revision=revision+1,updated_at=clock_timestamp() where id=p_id returning * into s;
 return public.interview_view(s);
end $$;
create function public.interview_seal(p_id uuid,p_revision integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.interview_lock();s public.interview_sessions%rowtype;begin
 select * into s from public.interview_sessions where id=p_id and user_id=u for update;
 if not found then raise exception 'RF_NOT_FOUND';end if;
 if s.revision is distinct from p_revision then raise exception 'RF_CONFLICT';end if;
 if s.state='active' then
  if not exists(select 1 from jsonb_each_text(s.answers) a where length(btrim(a.value))>=4) then raise exception 'RF_INVALID_INPUT';end if;
  update public.interview_sessions set state='sealed',updated_at=clock_timestamp() where id=p_id returning * into s;
 end if;
 return public.interview_view(s);
end $$;
-- Server-only lease: duplicate report requests cannot incur concurrent provider calls. A
-- crashed request may be retried after 180 seconds; at most three runs share one reservation.
create function public.interview_claim(p_id uuid,p_owner uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.interview_sessions%rowtype; t uuid;token uuid:=gen_random_uuid();v jsonb;begin
 perform pg_advisory_xact_lock(hashtextextended('identity:'||p_owner::text,0));
 if not public.identity_is_active(p_owner) then raise exception 'RF_FORBIDDEN';end if;
 select * into s from public.interview_sessions where id=p_id and user_id=p_owner for update;
 if not found then raise exception 'RF_NOT_FOUND';end if;
 if s.state='completed' then return jsonb_build_object('completed',true);end if;
 if s.state='active' or (s.lease_until>clock_timestamp()) or s.attempts>=3 then raise exception 'RF_CONFLICT';end if;
 if s.task_id is null then
  v:=public.identity_reserve_analysis(p_owner,'interview',s.id,s.id::text||':'||s.revision::text,'interview:'||s.id::text||':'||s.revision::text);
  t:=(v->>'taskId')::uuid;
 else t:=s.task_id;end if;
 v:=public.identity_start_task(t);
 if v->>'status'<>'running' or not public.identity_task_authorized(t) then raise exception 'RF_CONSENT_REQUIRED';end if;
 update public.interview_sessions set state='generating',task_id=t,lease_token=token,lease_until=clock_timestamp()+interval '180 seconds',attempts=attempts+1,error_code=null,updated_at=clock_timestamp() where id=p_id returning * into s;
 insert into public.interview_runs(id,session_id) values(token,s.id);
 return jsonb_build_object('session',public.interview_view(s),'taskId',t,'token',token);
end $$;
create function public.interview_settle(p_id uuid,p_owner uuid,p_token uuid,p_report jsonb,p_metadata jsonb,p_code text) returns boolean language plpgsql security definer set search_path='' as $$
declare s public.interview_sessions%rowtype;v jsonb;begin
 perform pg_advisory_xact_lock(hashtextextended('identity:'||p_owner::text,0));
 select * into s from public.interview_sessions where id=p_id and user_id=p_owner for update;
 if not found or s.lease_token is distinct from p_token or s.lease_until<=clock_timestamp() then return false;end if;
 if not public.identity_is_active(p_owner) or not public.identity_task_authorized(s.task_id) then
  update public.interview_sessions set state='sealed',lease_token=null,lease_until=null,error_code='RF_CONSENT_REQUIRED' where id=p_id;return false;
 end if;
 if p_report is not null then
  v:=public.identity_finish_task(s.task_id,s.id);
  if v->>'status'<>'succeeded' then return false;end if;
 end if;
 if p_report is null and s.attempts>=3 then perform public.identity_fail_task(s.task_id,'infrastructure');end if;
 update public.interview_runs set metadata=p_metadata where id=p_token;
 update public.interview_sessions set state=case when p_report is null then 'sealed' else 'completed' end,
 report=p_report,error_code=case when p_report is null then coalesce(p_code,'RF_UNAVAILABLE') else null end,
 lease_token=null,lease_until=null,updated_at=clock_timestamp() where id=p_id;
 return true;
end $$;
create function public.interview_delete(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=public.interview_lock();s public.interview_sessions%rowtype;begin
 select * into s from public.interview_sessions where id=p_id and user_id=u for update;
 if not found then raise exception 'RF_NOT_FOUND';end if;
 if s.task_id is not null then
  update public.identity_tasks set status='failed',failure_category='canceled',result_ref=null,finished_at=clock_timestamp() where id=s.task_id and status in ('queued','running');
  update public.identity_task_outbox set available=false where task_id=s.task_id;
  update public.usage_reservations set state='released',updated_at=clock_timestamp() where task_id=s.task_id and state='reserved';
 end if;
 delete from public.interview_sessions where id=p_id;
end $$;
-- Profile cascade also removes transcripts/reports/runs for deletion and restore overlays.
-- Wrap the existing snapshot to include interviews in owner-requested account exports.
alter function public.account_export_snapshot(uuid) rename to account_export_snapshot_before_interviews;
create function public.account_export_snapshot(u uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare v jsonb;begin
 v:=public.account_export_snapshot_before_interviews(u);
 return v||jsonb_build_object('interviews',coalesce((select jsonb_agg(public.interview_view(s)) from public.interview_sessions s where s.user_id=u),'[]'::jsonb));
end $$;
alter table public.interview_sessions enable row level security;
alter table public.interview_runs enable row level security;
revoke all on public.interview_sessions,public.interview_runs from public,anon,authenticated;
grant all on public.interview_sessions,public.interview_runs to service_role;
do $$ declare r record;begin
 for r in select oid::regprocedure name from pg_proc where pronamespace='public'::regnamespace and (proname like 'interview\_%' escape '\' or proname='account_export_snapshot') loop
 execute format('revoke all on function %s from public,anon,authenticated',r.name);
 execute format('grant execute on function %s to service_role',r.name);
 end loop;
end $$;
grant execute on function public.interview_list(),public.interview_find(uuid),public.interview_create(jsonb,text),public.interview_save(uuid,integer,jsonb),public.interview_seal(uuid,integer),public.interview_delete(uuid) to authenticated;
-- Keep telemetry's closed route family registry aligned with the new endpoint.
alter table public.telemetry_http drop constraint telemetry_http_family_check;
alter table public.telemetry_http add constraint telemetry_http_family_check check(family in ('account.deletion','account.exports','admin.account-deletions','admin.assessments','admin.catalog','admin.courses','admin.imports','admin.operations','admin.skills','applications','assessments','bookmarks','courses','evidence','identity','interviews','jobs','learning-plans','learning-progress','matches','profile','resume-downloads','resume-exports','resume-revisions','resume-versions','resumes','skills','tasks'));
