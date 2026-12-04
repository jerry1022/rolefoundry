-- Private JD preparation. Facts remain references to an immutable, owner-confirmed resume.
create table public.application_packets (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(user_id) on delete cascade,
 revision integer not null default 1 check(revision>0),
 input jsonb not null,
 resume_version_id uuid references public.resume_versions(id) on delete cascade,
 letter text check(char_length(letter)<=12000),
 checked jsonb not null default '[]'::jsonb,
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp()
);
create index application_packets_owner on public.application_packets(user_id,created_at desc,id);
create table public.application_packet_requests (
 user_id uuid not null references public.profiles(user_id) on delete cascade,
 request_key text not null, payload_hash text not null,
 packet_id uuid references public.application_packets(id) on delete set null,
 primary key(user_id,request_key)
);
alter table public.application_packets enable row level security;
alter table public.application_packet_requests enable row level security;
revoke all on public.application_packets, public.application_packet_requests from public, anon, authenticated;

create function public.application_packet_json(p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',p.id,'ownerId',p.user_id,'revision',p.revision,'input',p.input,
 'resume',case when p.resume_version_id is null then null else public.resume_version_json(p.resume_version_id) end,
 'letter',p.letter,'checked',p.checked,'createdAt',p.created_at,'updatedAt',p.updated_at)
 from public.application_packets p where p.id=p_id
$$;
create function public.application_packet_list() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();begin
 return jsonb_build_object('ownerId',u,'data',coalesce((select jsonb_agg(public.application_packet_json(id) order by created_at desc,id) from public.application_packets where user_id=u),'[]'::jsonb));
end $$;
create function public.application_packet_create(p_input jsonb,p_key text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();r public.application_packet_requests%rowtype;v_id uuid;v_resume uuid;v_hash text;
begin
 if p_key is null or p_key !~ '^[a-zA-Z0-9_-]{8,120}$' or not public.application_keys(p_input,array['title','company','description','resumeVersionId','locale']) then raise exception 'RF_INVALID_INPUT';end if;
 if jsonb_typeof(p_input->'title') is distinct from 'string' or jsonb_typeof(p_input->'company') is distinct from 'string' or jsonb_typeof(p_input->'description') is distinct from 'string'
 or not public.application_text(p_input->>'title',200,false) or not public.application_text(p_input->>'company',200) or not public.application_text(p_input->>'description',20000,false)
 or char_length(p_input->>'description')<30 or p_input->>'locale' not in ('en','zh-TW','ja') or jsonb_typeof(p_input->'locale') is distinct from 'string'
 or jsonb_typeof(p_input->'resumeVersionId') not in ('string','null') then raise exception 'RF_INVALID_INPUT';end if;
 v_hash:=encode(extensions.digest(p_input::text,'sha256'),'hex');
 select * into r from public.application_packet_requests where user_id=u and request_key=p_key;
 if found then
  if r.payload_hash<>v_hash then raise exception 'RF_CONFLICT';end if;
  if r.packet_id is null then raise exception 'RF_NOT_FOUND';end if;
  return public.application_packet_json(r.packet_id);
 end if;
 if (select count(*) from public.application_packets where user_id=u)>=50 or (select count(*) from public.application_packet_requests where user_id=u)>=2000 then raise exception 'RF_CONFLICT';end if;
 if p_input->>'resumeVersionId' is not null then
  begin v_resume:=(p_input->>'resumeVersionId')::uuid;exception when invalid_text_representation then raise exception 'RF_INVALID_INPUT';end;
  perform public.resume_version_find(v_resume);
 end if;
 insert into public.application_packets(user_id,input,resume_version_id) values(u,p_input,v_resume) returning id into v_id;
 insert into public.application_packet_requests(user_id,request_key,payload_hash,packet_id) values(u,p_key,v_hash,v_id);
 insert into public.identity_audit(actor_id,subject_id,action,resource_id) values(u,u,'application.packet_created',v_id);
 return public.application_packet_json(v_id);
end $$;
create function public.application_packet_edit(p_id uuid,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();p public.application_packets%rowtype;
begin
 select * into p from public.application_packets where id=p_id and user_id=u for update;
 if not found then raise exception 'RF_NOT_FOUND';end if;
 if not public.application_keys(p_data,array['expectedRevision','letter','checked']) or jsonb_typeof(p_data->'letter') is distinct from 'string' or not public.application_text(p_data->>'letter',12000)
 or jsonb_typeof(p_data->'expectedRevision')<>'number' or jsonb_typeof(p_data->'checked')<>'array' then raise exception 'RF_INVALID_INPUT';end if;
 if jsonb_array_length(p_data->'checked')>4 or exists(select 1 from jsonb_array_elements(p_data->'checked') x where jsonb_typeof(x)<>'string' or x#>>'{}' not in ('source','evidence','letter','destination'))
 or (select count(*)<>count(distinct x) from jsonb_array_elements(p_data->'checked') x) then raise exception 'RF_INVALID_INPUT';end if;
 if p_data->'expectedRevision'<>to_jsonb(p.revision) then raise exception 'RF_CONFLICT';end if;
 update public.application_packets set letter=p_data->>'letter',checked=p_data->'checked',revision=revision+1,updated_at=clock_timestamp() where id=p_id;
 return public.application_packet_json(p_id);
end $$;
create function public.application_packet_delete(p_id uuid,p_expected integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();p public.application_packets%rowtype;begin
 select * into p from public.application_packets where id=p_id and user_id=u for update;
 if not found then raise exception 'RF_NOT_FOUND';end if;
 if p_expected is null or p.revision<>p_expected then raise exception 'RF_CONFLICT';end if;
 delete from public.application_packets where id=p_id;
 return jsonb_build_object('deleted',true);
end $$;
create function public.application_packet_resume_delete() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.deleted_at is not null and old.deleted_at is null then
  delete from public.application_packets where resume_version_id in(select id from public.resume_versions where document_id=new.id);
 end if;return new;
end $$;
create trigger application_packets_resume_delete after update of deleted_at on public.resume_documents for each row execute function public.application_packet_resume_delete();
create trigger account_export_packet_delete before delete on public.application_packets for each row execute function public.account_export_privacy_change();

-- Keep the established export contract and append this newly introduced private collection.
alter function public.account_export_snapshot(uuid) rename to account_export_snapshot_before_packets;
create function public.account_export_snapshot(u uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare v jsonb:=public.account_export_snapshot_before_packets(u);begin
 return jsonb_set(v,'{data,applicationPackets}',coalesce((select jsonb_agg(public.application_packet_json(id) order by created_at,id) from public.application_packets where user_id=u),'[]'::jsonb));
end $$;
revoke all on function public.application_packet_json(uuid),public.application_packet_list(),public.application_packet_create(jsonb,text),public.application_packet_edit(uuid,jsonb),public.application_packet_delete(uuid,integer),public.application_packet_resume_delete(),public.account_export_snapshot(uuid),public.account_export_snapshot_before_packets(uuid) from public,anon,authenticated;
grant execute on function public.application_packet_list(),public.application_packet_create(jsonb,text),public.application_packet_edit(uuid,jsonb),public.application_packet_delete(uuid,integer) to authenticated;
