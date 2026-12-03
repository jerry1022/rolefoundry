-- Active-session coaching uses the existing interview consent and allowance.
-- It is disabled until its deployment route and recipients are configured.
alter table public.interview_sessions
 add column custom_questions jsonb not null default '{}' check(jsonb_typeof(custom_questions)='object' and octet_length(custom_questions::text)<20000),
 add column coaching jsonb not null default '{}' check(jsonb_typeof(coaching)='object' and octet_length(coaching::text)<20000),
 add column coach_token uuid, add column coach_until timestamptz,
 add column coach_task uuid references public.identity_tasks(id) on delete set null;
create or replace function public.interview_view(s public.interview_sessions) returns jsonb language sql stable set search_path='' as $$
 select to_jsonb(s)-'user_id'-'request_key'-'lease_token'-'task_id'-'question_version'-'coach_token'-'coach_until'-'coach_task'
$$;
create or replace function public.gateway_feature(p_purpose text) returns text language sql immutable set search_path='' as $$
 select case p_purpose when 'resume.wording' then 'resume' when 'resume.skill-extraction' then 'resume'
 when 'matching.semantic-rank' then 'matching' when 'assessment.short-answer' then 'assessment'
 when 'interview.report' then 'interview' when 'interview.coach' then 'interview' end
$$;
create function public.interview_coach_claim(p_id uuid,p_owner uuid,p_revision integer,p_kind text,p_question text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.interview_sessions%rowtype;token uuid:=gen_random_uuid();v jsonb;t uuid;begin
 perform pg_advisory_xact_lock(hashtextextended('identity:'||p_owner::text,0));
 if not public.identity_is_active(p_owner) then raise exception 'RF_FORBIDDEN';end if;
 select * into s from public.interview_sessions where id=p_id and user_id=p_owner for update;
 if not found then raise exception 'RF_NOT_FOUND';end if;
 if s.state<>'active' or s.revision is distinct from p_revision or s.coach_until>clock_timestamp() then raise exception 'RF_CONFLICT';end if;
 if p_kind is null or p_kind not in ('questions','followup') or p_question is null or p_question not in ('project','retrieval','evaluation','safety','collaboration') then raise exception 'RF_INVALID_INPUT';end if;
 if p_kind='questions' and (length(btrim(s.role_context))<12 or s.answers<>'{}'::jsonb or s.custom_questions<>'{}'::jsonb) then raise exception 'RF_CONFLICT';end if;
 if p_kind='followup' and (length(btrim(coalesce(s.answers->>p_question,'')))<4 or s.coaching ? p_question or length(coalesce(s.answers->>(p_question||'-followup'),''))>0) then raise exception 'RF_CONFLICT';end if;
 if s.coach_task is not null then perform public.identity_fail_task(s.coach_task,'infrastructure');end if;
 v:=public.identity_reserve_analysis(p_owner,'interview',s.id,s.id::text||':'||s.revision::text,'interview-coach:'||token::text);
 t:=(v->>'taskId')::uuid;v:=public.identity_start_task(t);
 if v->>'status'<>'running' or not public.identity_task_authorized(t) then raise exception 'RF_CONSENT_REQUIRED';end if;
 update public.interview_sessions set coach_token=token,coach_until=clock_timestamp()+interval '180 seconds',coach_task=t where id=p_id;
 return jsonb_build_object('session',public.interview_view(s),'taskId',t,'token',token);
end $$;
create function public.interview_coach_settle(p_id uuid,p_owner uuid,p_revision integer,p_token uuid,p_kind text,p_output jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare s public.interview_sessions%rowtype;q jsonb;items jsonb:='{}';v jsonb;begin
 perform pg_advisory_xact_lock(hashtextextended('identity:'||p_owner::text,0));
 select * into s from public.interview_sessions where id=p_id and user_id=p_owner for update;
 if not found or s.coach_token is distinct from p_token then return false;end if;
 if p_output is null or s.state<>'active' or s.revision is distinct from p_revision or s.coach_until<=clock_timestamp()
 or not public.identity_is_active(p_owner) or not public.identity_task_authorized(s.coach_task) then
  perform public.identity_fail_task(s.coach_task,'infrastructure');
  update public.interview_sessions set coach_token=null,coach_until=null,coach_task=null where id=p_id;return false;
 end if;
 if p_kind not in ('questions','followup') or jsonb_typeof(p_output->'questions')<>'array' or jsonb_array_length(p_output->'questions') not between 1 and 5 then raise exception 'RF_INVALID_INPUT';end if;
 for q in select value from jsonb_array_elements(p_output->'questions') loop
  if q->>'id' not in ('project','retrieval','evaluation','safety','collaboration') or length(q->>'prompt') not between 12 and 1000 or length(q->>'hint') not between 4 and 800 or length(q->>'quote') not between 4 and 600
  or position((q->>'quote') in (case when p_kind='questions' then s.role_context else coalesce(s.answers->>(q->>'id'),'') end))=0
  or items ? (q->>'id') then raise exception 'RF_INVALID_INPUT';end if;
  items:=items||jsonb_build_object(q->>'id',q-'id');
 end loop;
 if (p_kind='questions' and (jsonb_array_length(p_output->'questions')<>5 or s.answers<>'{}'::jsonb or s.custom_questions<>'{}'::jsonb))
 or (p_kind='followup' and (jsonb_array_length(p_output->'questions')<>1 or exists(select 1 from jsonb_object_keys(items) k where s.coaching ? k or length(coalesce(s.answers->>(k||'-followup'),''))>0))) then raise exception 'RF_CONFLICT';end if;
 v:=public.identity_finish_task(s.coach_task,s.id);
 if v->>'status'<>'succeeded' then return false;end if;
 update public.interview_sessions set
 custom_questions=case when p_kind='questions' then items else custom_questions end,
 coaching=case when p_kind='followup' then coaching||items else coaching end,
 revision=revision+1,updated_at=clock_timestamp(),coach_token=null,coach_until=null,coach_task=null where id=p_id;
 return true;
end $$;
revoke all on function public.interview_coach_claim(uuid,uuid,integer,text,text),public.interview_coach_settle(uuid,uuid,integer,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.interview_coach_claim(uuid,uuid,integer,text,text),public.interview_coach_settle(uuid,uuid,integer,uuid,text,jsonb) to service_role;
alter function public.interview_delete(uuid) rename to interview_delete_before_coaching;
create function public.interview_delete(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=public.interview_lock();t uuid;begin
 select coach_task into t from public.interview_sessions where id=p_id and user_id=u for update;
 if t is not null then perform public.identity_fail_task(t,'canceled');end if;
 perform public.interview_delete_before_coaching(p_id);
end $$;
revoke all on function public.interview_delete(uuid),public.interview_delete_before_coaching(uuid) from public,anon,authenticated;
grant execute on function public.interview_delete(uuid) to authenticated,service_role;
grant execute on function public.interview_delete_before_coaching(uuid) to service_role;
