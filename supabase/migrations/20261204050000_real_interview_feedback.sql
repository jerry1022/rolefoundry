-- Owner-recorded interview notes. They are never represented as verified employer statements.
create table public.interview_feedback (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references public.profiles(user_id) on delete cascade,
 company text not null,title text not null,question text not null,original_answer text not null,feedback_text text not null,
 interview_date date,origin text not null check(origin in ('real','practice')),
 revision integer not null default 1 check(revision>0),reflection text not null default '',next_answer text not null default '',reviewed boolean not null default false,created_at timestamptz not null default clock_timestamp()
);
create table public.interview_feedback_requests (
 user_id uuid not null references public.profiles(user_id) on delete cascade,request_key text not null,payload_hash text not null,
 feedback_id uuid references public.interview_feedback(id) on delete set null,primary key(user_id,request_key)
);
alter table public.interview_sessions add column feedback_ref uuid references public.interview_feedback(id) on delete cascade,
 add column feedback_question_id text check(feedback_question_id in ('project','retrieval','evaluation','safety','collaboration')),
 add column feedback_origin text check(feedback_origin in ('real','practice'));
create table public.interview_feedback_practice_requests (
 user_id uuid not null references public.profiles(user_id) on delete cascade,request_key text not null,payload_hash text not null,
 session_id uuid references public.interview_sessions(id) on delete set null,primary key(user_id,request_key)
);
alter table public.interview_feedback enable row level security;
alter table public.interview_feedback_requests enable row level security;
alter table public.interview_feedback_practice_requests enable row level security;
revoke all on public.interview_feedback,public.interview_feedback_requests,public.interview_feedback_practice_requests from public,anon,authenticated;

create function public.interview_feedback_pin() returns trigger language plpgsql security definer set search_path='' as $$
declare f public.interview_feedback%rowtype;v_index integer;begin
 if tg_op='UPDATE' and old.feedback_ref is not null and (new.feedback_ref is distinct from old.feedback_ref or new.feedback_question_id is distinct from old.feedback_question_id) then raise exception 'RF_CONFLICT';end if;
 if new.retake_of is not null and new.feedback_ref is null then
  select feedback_ref,feedback_question_id into new.feedback_ref,new.feedback_question_id from public.interview_sessions where id=new.retake_of and user_id=new.user_id;
 end if;
 if new.feedback_ref is not null then
  select * into f from public.interview_feedback where id=new.feedback_ref and user_id=new.user_id;if not found then raise exception 'RF_NOT_FOUND';end if;
  select (ordinal-1)::integer into v_index from jsonb_array_elements(new.question_set) with ordinality q(value,ordinal) where value->>'id'=new.feedback_question_id;
  if v_index is null then raise exception 'RF_INVALID_INPUT';end if;
  new.question_set:=jsonb_set(new.question_set,array[v_index::text,'prompt'],to_jsonb(f.question));
  new.custom_questions:=new.custom_questions-new.feedback_question_id;
  new.feedback_origin:=f.origin;
 end if;return new;
end $$;
create trigger interview_feedback_pin before insert or update of feedback_ref,feedback_question_id,question_set,custom_questions on public.interview_sessions for each row execute function public.interview_feedback_pin();
create function public.interview_feedback_immutable() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (new.company,new.title,new.question,new.original_answer,new.feedback_text,new.interview_date,new.origin) is distinct from (old.company,old.title,old.question,old.original_answer,old.feedback_text,old.interview_date,old.origin) then raise exception 'RF_CONFLICT';end if;return new;
end $$;
create trigger interview_feedback_immutable before update on public.interview_feedback for each row execute function public.interview_feedback_immutable();
create function public.interview_feedback_json(p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',f.id,'ownerId',f.user_id,'revision',f.revision,'company',f.company,'title',f.title,'question',f.question,'originalAnswer',f.original_answer,'feedback',f.feedback_text,'interviewDate',f.interview_date,'origin',f.origin,'reflection',f.reflection,'nextAnswer',f.next_answer,'reviewed',f.reviewed,'createdAt',f.created_at,
 'practices',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'questionId',s.feedback_question_id,'state',s.state,'answer',coalesce(s.answers->>s.feedback_question_id,''),
 'reviews',coalesce((select jsonb_agg(r) from jsonb_array_elements(coalesce(s.report->'feedback'->'reviews','[]'::jsonb)) r where r->>'answerRef'=s.feedback_question_id),'[]'::jsonb),'createdAt',s.created_at) order by s.created_at desc,s.id) from public.interview_sessions s where s.feedback_ref=f.id and s.user_id=f.user_id),'[]'::jsonb)) from public.interview_feedback f where f.id=p_id
$$;
create function public.interview_feedback_list() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();begin return jsonb_build_object('ownerId',u,'data',coalesce((select jsonb_agg(public.interview_feedback_json(id) order by created_at desc,id) from public.interview_feedback where user_id=u),'[]'::jsonb));end $$;
create function public.interview_feedback_create(p_input jsonb,p_key text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();r public.interview_feedback_requests%rowtype;v_hash text;v_id uuid;v_date date;begin
 if p_key is null or p_key !~ '^[a-zA-Z0-9_-]{8,120}$' or not public.application_keys(p_input,array['company','title','question','originalAnswer','feedback','interviewDate','origin'])
 or jsonb_typeof(p_input->'company') is distinct from 'string' or not public.application_text(p_input->>'company',200)
 or jsonb_typeof(p_input->'title') is distinct from 'string' or not public.application_text(p_input->>'title',200,false)
 or jsonb_typeof(p_input->'question') is distinct from 'string' or not public.application_text(p_input->>'question',2000,false) or length(btrim(p_input->>'question'))<4
 or jsonb_typeof(p_input->'originalAnswer') is distinct from 'string' or not public.application_text(p_input->>'originalAnswer',4000)
 or jsonb_typeof(p_input->'feedback') is distinct from 'string' or not public.application_text(p_input->>'feedback',4000)
 or jsonb_typeof(p_input->'origin') is distinct from 'string' or p_input->>'origin' not in ('real','practice') or jsonb_typeof(p_input->'interviewDate') not in ('string','null') then raise exception 'RF_INVALID_INPUT';end if;
 if p_input->>'interviewDate' is not null then if p_input->>'interviewDate' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'RF_INVALID_INPUT';end if;v_date:=(p_input->>'interviewDate')::date;if v_date<'2000-01-01'::date or v_date>'2100-12-31'::date then raise exception 'RF_INVALID_INPUT';end if;end if;
 v_hash:=encode(extensions.digest(p_input::text,'sha256'),'hex');select * into r from public.interview_feedback_requests where user_id=u and request_key=p_key;
 if found then if r.payload_hash<>v_hash then raise exception 'RF_CONFLICT';end if;if r.feedback_id is null then raise exception 'RF_NOT_FOUND';end if;return public.interview_feedback_json(r.feedback_id);end if;
 if (select count(*) from public.interview_feedback where user_id=u)>=50 or (select count(*) from public.interview_feedback_requests where user_id=u)>=2000 then raise exception 'RF_CONFLICT';end if;
 insert into public.interview_feedback(user_id,company,title,question,original_answer,feedback_text,interview_date,origin) values(u,p_input->>'company',p_input->>'title',p_input->>'question',p_input->>'originalAnswer',p_input->>'feedback',v_date,p_input->>'origin') returning id into v_id;
 insert into public.interview_feedback_requests values(u,p_key,v_hash,v_id);return public.interview_feedback_json(v_id);
 exception when invalid_text_representation or datetime_field_overflow or invalid_datetime_format then raise exception 'RF_INVALID_INPUT';end $$;
create function public.interview_feedback_edit(p_id uuid,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();f public.interview_feedback%rowtype;begin
 select * into f from public.interview_feedback where id=p_id and user_id=u for update;if not found then raise exception 'RF_NOT_FOUND';end if;
 if not public.application_keys(p_data,array['expectedRevision','reflection','nextAnswer','reviewed']) or jsonb_typeof(p_data->'expectedRevision') is distinct from 'number'
 or jsonb_typeof(p_data->'reflection') is distinct from 'string' or not public.application_text(p_data->>'reflection',3000)
 or jsonb_typeof(p_data->'nextAnswer') is distinct from 'string' or not public.application_text(p_data->>'nextAnswer',4000) or jsonb_typeof(p_data->'reviewed') is distinct from 'boolean' then raise exception 'RF_INVALID_INPUT';end if;
 if p_data->'expectedRevision'<>to_jsonb(f.revision) then raise exception 'RF_CONFLICT';end if;
 update public.interview_feedback set reflection=p_data->>'reflection',next_answer=p_data->>'nextAnswer',reviewed=(p_data->>'reviewed')::boolean,revision=revision+1 where id=p_id;return public.interview_feedback_json(p_id);
end $$;
create function public.interview_feedback_practice(p_id uuid,p_input jsonb,p_key text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();f public.interview_feedback%rowtype;r public.interview_feedback_practice_requests%rowtype;v_hash text;v_id uuid;v_session jsonb;v_key text;begin
 if p_key is null or p_key !~ '^[a-zA-Z0-9_-]{8,120}$' or not public.application_keys(p_input,array['expectedRevision','questionId','locale','level','weeklyHours'])
 or jsonb_typeof(p_input->'expectedRevision') is distinct from 'number' or jsonb_typeof(p_input->'questionId') is distinct from 'string' or p_input->>'questionId' not in ('project','retrieval','evaluation','safety','collaboration') then raise exception 'RF_INVALID_INPUT';end if;
 v_hash:=encode(extensions.digest(jsonb_build_object('id',p_id,'input',p_input)::text,'sha256'),'hex');
 select * into r from public.interview_feedback_practice_requests where user_id=u and request_key=p_key;if found then
 if r.payload_hash<>v_hash then raise exception 'RF_CONFLICT';end if;if r.session_id is null then raise exception 'RF_NOT_FOUND';end if;
 return jsonb_build_object('record',public.interview_feedback_json(p_id),'session',public.interview_find(r.session_id));end if;
 select * into f from public.interview_feedback where id=p_id and user_id=u for update;if not found then raise exception 'RF_NOT_FOUND';end if;
 if p_input->'expectedRevision'<>to_jsonb(f.revision) then raise exception 'RF_CONFLICT';end if;
 if (select count(*) from public.interview_feedback_practice_requests where user_id=u)>=2000 then raise exception 'RF_CONFLICT';end if;
 v_key:='feedback-'||p_key;if exists(select 1 from public.interview_sessions where user_id=u and request_key=v_key) then raise exception 'RF_CONFLICT';end if;
 v_session:=public.interview_create(jsonb_build_object('locale',p_input->'locale','level',p_input->'level','weeklyHours',p_input->'weeklyHours','roleContext',f.title||case when f.company='' then '' else ' · '||f.company end),v_key);
 v_id:=(v_session->>'id')::uuid;update public.interview_sessions set feedback_ref=f.id,feedback_question_id=p_input->>'questionId' where id=v_id;
 insert into public.interview_feedback_practice_requests values(u,p_key,v_hash,v_id);
 return jsonb_build_object('record',public.interview_feedback_json(f.id),'session',public.interview_find(v_id));
end $$;
create function public.interview_feedback_delete(p_id uuid,p_expected integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();f public.interview_feedback%rowtype;v_id uuid;begin
 select * into f from public.interview_feedback where id=p_id and user_id=u for update;if not found then raise exception 'RF_NOT_FOUND';end if;
 if p_expected is null or p_expected<>f.revision then raise exception 'RF_CONFLICT';end if;
 for v_id in select id from public.interview_sessions where feedback_ref=f.id and user_id=u loop perform public.interview_delete(v_id);end loop;
 delete from public.interview_feedback where id=f.id;return jsonb_build_object('deleted',true);
end $$;
-- Keep the recorded question pinned; a follow-up may still use the existing consented coach.
alter function public.interview_coach_claim(uuid,uuid,integer,text,text) rename to interview_coach_claim_before_feedback;
create function public.interview_coach_claim(p_id uuid,p_owner uuid,p_revision integer,p_kind text,p_question text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if p_kind='questions' and exists(select 1 from public.interview_sessions where id=p_id and user_id=p_owner and feedback_ref is not null) then raise exception 'RF_CONFLICT';end if;
 return public.interview_coach_claim_before_feedback(p_id,p_owner,p_revision,p_kind,p_question);
end $$;
create trigger account_export_feedback_delete before delete on public.interview_feedback for each row execute function public.account_export_privacy_change();
alter function public.account_export_snapshot(uuid) rename to account_export_snapshot_before_feedback;
create function public.account_export_snapshot(u uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare v jsonb:=public.account_export_snapshot_before_feedback(u);begin
 return jsonb_set(v,'{data,interviewFeedback}',coalesce((select jsonb_agg(public.interview_feedback_json(id) order by created_at,id) from public.interview_feedback where user_id=u),'[]'::jsonb));
end $$;
revoke all on function public.interview_feedback_pin(),public.interview_feedback_immutable(),public.interview_feedback_json(uuid),public.interview_feedback_list(),public.interview_feedback_create(jsonb,text),public.interview_feedback_edit(uuid,jsonb),public.interview_feedback_practice(uuid,jsonb,text),public.interview_feedback_delete(uuid,integer),public.interview_coach_claim_before_feedback(uuid,uuid,integer,text,text),public.interview_coach_claim(uuid,uuid,integer,text,text),public.account_export_snapshot(uuid),public.account_export_snapshot_before_feedback(uuid) from public,anon,authenticated,service_role;
grant execute on function public.interview_feedback_list(),public.interview_feedback_create(jsonb,text),public.interview_feedback_edit(uuid,jsonb),public.interview_feedback_practice(uuid,jsonb,text),public.interview_feedback_delete(uuid,integer) to authenticated;
grant execute on function public.interview_coach_claim(uuid,uuid,integer,text,text),public.account_export_snapshot(uuid),public.account_export_snapshot_before_feedback(uuid) to service_role;
