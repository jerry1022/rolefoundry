-- Preserve the exact application cycle on an owner’s practice and its retakes.
-- A removed application clears the link from the saved interview.
alter table public.applications add constraint application_id_owner_unique unique(id,user_id);
alter table public.interview_sessions add column application_id uuid,
 add constraint interview_application_owner_fk foreign key(application_id,user_id)
 references public.applications(id,user_id) on delete set null (application_id);
create index interview_application_link on public.interview_sessions(application_id,user_id) where application_id is not null;

create or replace function public.interview_create(p_input jsonb,p_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=public.interview_lock();s public.interview_sessions%rowtype;previous_row public.interview_sessions%rowtype;
 r uuid;application_ref uuid;context text;mode text;chosen integer:=0;snapshot jsonb;customized jsonb:='{}';begin
 if p_input is null or jsonb_typeof(p_input) is distinct from 'object' or p_key is null or length(p_key) not between 8 and 200 then raise exception 'RF_INVALID_INPUT';end if;
 context:=coalesce(p_input->>'roleContext','');mode:=coalesce(p_input->>'retakeMode','same');
 if (p_input->>'locale') is null or (p_input->>'locale') not in ('en','zh-TW','ja')
 or (p_input->>'level') is null or (p_input->>'level') not in ('junior','mid','senior')
 or jsonb_typeof(p_input->'weeklyHours') is distinct from 'number' or (p_input->>'weeklyHours')::numeric not between 1 and 10
 or length(context)>4000 or (p_input ? 'roleContext' and jsonb_typeof(p_input->'roleContext') is distinct from 'string')
 or mode not in ('same','alternate') or (p_input ? 'retakeMode' and jsonb_typeof(p_input->'retakeMode') is distinct from 'string')
 or (p_input ? 'retakeOf' and jsonb_typeof(p_input->'retakeOf') is distinct from 'string')
 or (p_input ? 'applicationId' and jsonb_typeof(p_input->'applicationId') is distinct from 'string')
 or exists(select 1 from jsonb_object_keys(p_input) k where k not in ('locale','level','weeklyHours','retakeOf','roleContext','retakeMode','applicationId')) then raise exception 'RF_INVALID_INPUT';end if;
 r:=(p_input->>'retakeOf')::uuid;
 application_ref:=(p_input->>'applicationId')::uuid;
 if (r is null and mode='alternate') or (r is not null and application_ref is not null) then raise exception 'RF_INVALID_INPUT';end if;
 select * into s from public.interview_sessions where user_id=u and request_key=p_key;
 if found then
  if s.locale<>p_input->>'locale' or s.level<>p_input->>'level' or s.weekly_hours<>(p_input->>'weeklyHours')::numeric
  or s.retake_of is distinct from r or (r is null and s.application_id is distinct from application_ref) or s.role_context<>context or s.retake_mode<>(case when r is null then 'initial' else mode end) then raise exception 'RF_CONFLICT';end if;
  return public.interview_view(s);
 end if;
 if (select count(*) from public.interview_sessions where user_id=u)>=50 then raise exception 'RF_CONFLICT';end if;
 if r is null and application_ref is not null and not exists(
  select 1 from public.applications where id=application_ref and user_id=u and stage<>'Closed'
 ) then raise exception 'RF_NOT_FOUND';end if;
 if r is not null then
  select * into previous_row from public.interview_sessions where id=r and user_id=u and state='completed';
  if not found then raise exception 'RF_NOT_FOUND';end if;
  application_ref:=previous_row.application_id;
  if previous_row.locale<>p_input->>'locale' or previous_row.level<>p_input->>'level' or previous_row.role_context<>context then raise exception 'RF_INVALID_INPUT';end if;
  chosen:=case when mode='alternate' then (previous_row.question_form+1)%3 else previous_row.question_form end;
  if mode='same' then
   snapshot:=previous_row.question_set;customized:=previous_row.custom_questions;
  end if;
 end if;
 if snapshot is null or jsonb_array_length(snapshot)=0 then
  select questions into snapshot from public.interview_question_sets where locale=p_input->>'locale' and form=chosen;
 end if;
 if snapshot is null then raise exception 'RF_UNAVAILABLE';end if;
 insert into public.interview_sessions(user_id,request_key,locale,level,weekly_hours,retake_of,role_context,question_form,question_set,retake_mode,custom_questions,application_id)
 values(u,p_key,p_input->>'locale',p_input->>'level',(p_input->>'weeklyHours')::numeric,r,context,chosen,snapshot,case when r is null then 'initial' else mode end,customized,application_ref) returning * into s;
 return public.interview_view(s);
 exception when invalid_text_representation or numeric_value_out_of_range then raise exception 'RF_INVALID_INPUT';
end $$;
