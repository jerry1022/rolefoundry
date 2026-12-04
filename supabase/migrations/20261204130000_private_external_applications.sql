-- Owner-supplied external targets remain private; no public jobs or catalog sources are created.
create function public.application_external_url(p_url text) returns boolean language plpgsql immutable set search_path='' as $$
declare authority text;port text;
begin
 if p_url is null then return true;end if;
 if length(p_url)>2048 or p_url !~ '^https://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?([/?#][^[:space:][:cntrl:]\\]*)?$' then return false;end if;
 authority:=split_part(split_part(split_part(substr(p_url,9),'/',1),'?',1),'#',1);
 if position(':' in authority)>0 then port:=split_part(authority,':',2);if port::integer not between 1 and 65535 then return false;end if;end if;
 return true;
end $$;

create or replace function public.application_json(p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',a.id,'ownerId',a.user_id,'revision',a.revision,'cycle',a.cycle,'targetKind',case when a.job_snapshot->>'targetKind'='external' then 'external' else 'catalog' end,'externalUrl',a.job_snapshot->'externalUrl','jobId',case when a.job_snapshot->>'targetKind'='external' then null else a.job_key end,'jobVersionId',a.job_snapshot->'jobVersionId',
 'title',a.job_snapshot->'title','company',a.job_snapshot->'company','available',public.catalog_job_visible(a.job_id),
 'sources',(select coalesce(jsonb_agg(s||jsonb_build_object('available',public.catalog_tracking_source_current((s->>'id')::uuid,s->>'url'))),'[]'::jsonb) from jsonb_array_elements(a.job_snapshot->'sources') s),
 'stage',a.stage,'note',a.note,'confirmationReference',a.confirmation_reference,
 'resume',public.resume_tracking_reference(a.resume_version_id,a.user_id),
 'followUps',(select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'title',f.title,'dueAt',f.due_at,'completed',f.completed,'createdAt',f.created_at) order by f.completed,f.due_at,f.id),'[]'::jsonb) from public.follow_up_tasks f where f.application_id=a.id),
 'createdAt',a.created_at,'updatedAt',a.updated_at) from public.applications a where a.id=p_id
$$;
revoke all on function public.application_json(uuid),public.application_external_url(text) from public,anon,authenticated,service_role;
grant execute on function public.application_json(uuid) to service_role;

create function public.application_track_external(p_data jsonb,p_key text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();r public.application_requests%rowtype;v_id uuid;v_hash text;target uuid:=gen_random_uuid();
begin
 if not public.application_keys(p_data,array['title','company','externalUrl'])
 or jsonb_typeof(p_data->'title') is distinct from 'string' or jsonb_typeof(p_data->'company') is distinct from 'string'
 or not public.application_text(btrim(p_data->>'title'),200,false) or not public.application_text(btrim(p_data->>'company'),200,false)
 or (p_data->>'title') !~ '[^[:space:]]' or (p_data->>'company') !~ '[^[:space:]]'
 or (p_data->'externalUrl'<>'null'::jsonb and (jsonb_typeof(p_data->'externalUrl') is distinct from 'string' or not public.application_external_url(p_data->>'externalUrl')))
 or p_key is null or length(p_key) not between 8 and 200 then raise exception 'RF_INVALID_INPUT';end if;
 v_hash:=md5(p_data::text);
 select * into r from public.application_requests where user_id=u and operation='external' and request_key=p_key;
 if found then if r.request_hash<>v_hash or r.application_id is null then raise exception 'RF_CONFLICT';end if;return public.application_json(r.application_id);end if;
 perform public.application_request_limit(u,p_key);
 if (select count(*) from public.applications where user_id=u)>=500 then raise exception 'RF_APPLICATION_LIMIT';end if;
 insert into public.applications(user_id,job_id,job_key,job_snapshot,cycle) values(u,null,target,
 jsonb_build_object('targetKind','external','title',btrim(p_data->>'title'),'company',btrim(p_data->>'company'),'externalUrl',p_data->'externalUrl','jobVersionId',null,'sources','[]'::jsonb),1) returning id into v_id;
 perform public.application_event(v_id,'tracked',null);
 insert into public.application_requests values(u,'external',p_key,v_hash,v_id,null);
 return public.application_json(v_id);
end $$;
revoke all on function public.application_track_external(jsonb,text) from public,anon,authenticated,service_role;
grant execute on function public.application_track_external(jsonb,text) to authenticated;

create or replace function public.application_new_cycle(p_id uuid,p_expected bigint,p_key text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();a public.applications%rowtype;r public.application_requests%rowtype;v_id uuid;v_hash text:=md5(jsonb_build_array(p_id,p_expected)::text);v_cycle integer;
begin
 if p_key is null or length(p_key) not between 8 and 200 then raise exception 'RF_INVALID_INPUT';end if;
 select * into r from public.application_requests where user_id=u and operation='cycle' and request_key=p_key;
 if found then if r.request_hash<>v_hash or r.application_id is null then raise exception 'RF_CONFLICT';end if;return public.application_json(r.application_id);end if;
 select * into a from public.applications where id=p_id and user_id=u for update;if not found then raise exception 'RF_NOT_FOUND';end if;
 if a.revision is distinct from p_expected or a.stage<>'Closed' or exists(select 1 from public.applications where user_id=u and job_key=a.job_key and stage<>'Closed') then raise exception 'RF_CONFLICT';end if;
 perform public.application_request_limit(u,p_key);
 if a.job_snapshot->>'targetKind'='external' then
  if (select count(*) from public.applications where user_id=u)>=500 then raise exception 'RF_APPLICATION_LIMIT';end if;
  select max(cycle)+1 into v_cycle from public.applications where user_id=u and job_key=a.job_key;
  insert into public.applications(user_id,job_id,job_key,job_snapshot,cycle) values(u,null,a.job_key,a.job_snapshot,v_cycle) returning id into v_id;
  perform public.application_event(v_id,'tracked',null);
 else v_id:=public.application_create(u,a.job_key);end if;
 insert into public.application_requests values(u,'cycle',p_key,v_hash,v_id,null);return public.application_json(v_id);
end $$;
notify pgrst,'reload schema';
