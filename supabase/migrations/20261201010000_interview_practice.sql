-- Optional target-role context and private practice evidence, exported/deleted with the session.
alter table public.interview_sessions add column role_context text not null default '' check(length(role_context)<=4000);
alter table public.interview_sessions add column practice jsonb not null default '{}' check(jsonb_typeof(practice)='object' and octet_length(practice::text)<=20000);
update public.consent_policies set description='Allow your selected engineering interview questions, optional target-role description and submitted answers to be sent to approved AI recipients for formative feedback. Contact details are minimized. Private practice evidence links are not sent to AI. Reports are practice suggestions, not hiring decisions or certified ability scores.' where purpose='interview' and version='2026-12-01';
create or replace function public.interview_create(p_input jsonb,p_key text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.interview_lock();s public.interview_sessions%rowtype;r uuid:=(p_input->>'retakeOf')::uuid;context text:=coalesce(p_input->>'roleContext','');begin
 if p_key is null or length(p_key) not between 8 and 200 or jsonb_typeof(p_input)<>'object'
 or (p_input->>'locale') is null or (p_input->>'locale') not in ('en','zh-TW','ja')
 or (p_input->>'level') is null or (p_input->>'level') not in ('junior','mid','senior')
 or (p_input->>'weeklyHours') is null or (p_input->>'weeklyHours')::numeric not between 1 and 10
 or length(context)>4000 or (p_input ? 'roleContext' and jsonb_typeof(p_input->'roleContext')<>'string') then raise exception 'RF_INVALID_INPUT';end if;
 select * into s from public.interview_sessions where user_id=u and request_key=p_key;
 if found then
  if s.locale<>p_input->>'locale' or s.level<>p_input->>'level' or s.weekly_hours<>(p_input->>'weeklyHours')::numeric or s.retake_of is distinct from r or s.role_context<>context then raise exception 'RF_CONFLICT';end if;
  return public.interview_view(s);
 end if;
 if (select count(*) from public.interview_sessions where user_id=u)>=50 then raise exception 'RF_CONFLICT';end if;
 if r is not null and not exists(select 1 from public.interview_sessions where id=r and user_id=u and state='completed') then raise exception 'RF_NOT_FOUND';end if;
 insert into public.interview_sessions(user_id,request_key,locale,level,weekly_hours,retake_of,role_context)
 values(u,p_key,p_input->>'locale',p_input->>'level',(p_input->>'weeklyHours')::numeric,r,context) returning * into s;
 return public.interview_view(s);
end $$;
create function public.interview_practice(p_id uuid,p_input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.interview_lock();s public.interview_sessions%rowtype;i integer:=(p_input->>'index')::integer;v jsonb;reviews integer;reviewed_at timestamptz;next_due timestamptz;link text:=p_input->>'evidenceUrl';begin
 select * into s from public.interview_sessions where id=p_id and user_id=u for update;
 if not found then raise exception 'RF_NOT_FOUND';end if;
 if s.state<>'completed' or s.revision is distinct from (p_input->>'expectedRevision')::integer then raise exception 'RF_CONFLICT';end if;
 if i is null or i<0 or i>=coalesce(jsonb_array_length(s.report->'plan'),0) or i>5 or link is null or length(link)>2000
 or (link<>'' and (link!~'^https://[^/?#@[:space:]]+([/?#].*)?$' or link~'[[:cntrl:]]'))
 or jsonb_typeof(p_input->'reviewed') is distinct from 'boolean' then raise exception 'RF_INVALID_INPUT';end if;
 v:=s.practice->i::text;
 reviews:=coalesce((v->>'reviews')::integer,0);reviewed_at:=(v->>'reviewedAt')::timestamptz;next_due:=(v->>'nextDue')::timestamptz;
 if (p_input->>'reviewed')::boolean then
  -- A fresh click or replay cannot inflate the review count before the next due date.
  if next_due is not null and next_due>clock_timestamp() then raise exception 'RF_CONFLICT';end if;
  reviews:=reviews+1;reviewed_at:=clock_timestamp();next_due:=reviewed_at+make_interval(days=>case reviews when 1 then 1 when 2 then 3 when 3 then 7 else 14 end);
 end if;
 update public.interview_sessions set practice=jsonb_set(practice,array[i::text],jsonb_build_object('evidenceUrl',link,'reviews',reviews,'reviewedAt',reviewed_at,'nextDue',next_due)),revision=revision+1,updated_at=clock_timestamp() where id=p_id returning * into s;
 return public.interview_view(s);
end $$;
revoke all on function public.interview_practice(uuid,jsonb) from public,anon;
grant execute on function public.interview_practice(uuid,jsonb) to authenticated,service_role;
