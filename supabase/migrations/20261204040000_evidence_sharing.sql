-- Explicitly published snapshots. Bearer tokens are never stored or exported in plaintext.
create table public.evidence_shares (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references public.profiles(user_id) on delete cascade,
 packet_id uuid not null references public.application_packets(id) on delete cascade,input jsonb not null,
 payload jsonb not null check(octet_length(payload::text)<=200000),token_hash text unique check(token_hash ~ '^[a-f0-9]{64}$'),
 revision integer not null default 1 check(revision>0),published_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null default clock_timestamp()+interval '7 days',revoked_at timestamptz
);
create table public.evidence_share_requests (
 user_id uuid not null references public.profiles(user_id) on delete cascade,request_key text not null,payload_hash text not null,
 share_id uuid references public.evidence_shares(id) on delete set null,primary key(user_id,request_key)
);
alter table public.evidence_shares enable row level security;
alter table public.evidence_share_requests enable row level security;
revoke all on public.evidence_shares,public.evidence_share_requests from public,anon,authenticated;
create function public.evidence_share_payload(p_input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.identity_require_user();p public.application_packets%rowtype;v_facts jsonb;v_projects jsonb;v_resume jsonb;begin
 if not public.application_keys(p_input,array['packetId','publicName','factIds','projectIds','projectRevisions','publishConsent'])
 or p_input->'publishConsent' is distinct from 'true'::jsonb or jsonb_typeof(p_input->'packetId') is distinct from 'string'
 or jsonb_typeof(p_input->'publicName') is distinct from 'string' or not public.application_text(p_input->>'publicName',100)
 or jsonb_typeof(p_input->'factIds') is distinct from 'array' or jsonb_typeof(p_input->'projectIds') is distinct from 'array' or jsonb_typeof(p_input->'projectRevisions') is distinct from 'object' then raise exception 'RF_INVALID_INPUT';end if;
 if jsonb_array_length(p_input->'factIds')>10 or jsonb_array_length(p_input->'projectIds')>3 or jsonb_array_length(p_input->'factIds')+jsonb_array_length(p_input->'projectIds')=0 then raise exception 'RF_INVALID_INPUT';end if;
 if p_input->>'publicName' ~ '[[:cntrl:]]' or (select count(*) from jsonb_object_keys(p_input->'projectRevisions'))<>jsonb_array_length(p_input->'projectIds') then raise exception 'RF_INVALID_INPUT';end if;
 select * into p from public.application_packets where id=(p_input->>'packetId')::uuid and user_id=u;if not found then raise exception 'RF_NOT_FOUND';end if;
 if p.resume_version_id is not null then v_resume:=public.resume_version_find(p.resume_version_id);end if;
 select coalesce(jsonb_agg(jsonb_build_object('text',f->>'text','kind',f->>'kind','state',f->>'state') order by f->>'id'),'[]'::jsonb) into v_facts
 from jsonb_array_elements(coalesce(v_resume->'content'->'facts','[]'::jsonb)) f
 where f->>'kind'<>'contact' and p_input->'factIds' ? (f->>'id');
 select coalesce(jsonb_agg(jsonb_build_object('title',p.input->>'title','url',q.evidence_url,'completed',q.completed @> '["baseline","evaluation","readme"]'::jsonb) order by q.id),'[]'::jsonb) into v_projects
 from public.portfolio_projects q where q.user_id=u and q.packet_id=p.id and q.evidence_url is not null and p_input->'projectIds' ? q.id::text and p_input->'projectRevisions'->q.id::text=to_jsonb(q.revision);
 if jsonb_array_length(v_facts)<>jsonb_array_length(p_input->'factIds') or jsonb_array_length(v_projects)<>jsonb_array_length(p_input->'projectIds') then raise exception 'RF_INVALID_INPUT';end if;
 return jsonb_build_object('publicName',p_input->>'publicName','title',p.input->>'title','company',p.input->>'company','facts',v_facts,'projects',v_projects);
 exception when invalid_text_representation then raise exception 'RF_INVALID_INPUT';end $$;
create function public.evidence_share_json(p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',id,'ownerId',user_id,'revision',revision,'input',input,'payload',payload,'publishedAt',published_at,'expiresAt',expires_at,'revokedAt',revoked_at) from public.evidence_shares where id=p_id
$$;
create function public.evidence_share_list() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();begin
 return jsonb_build_object('ownerId',u,'data',coalesce((select jsonb_agg(public.evidence_share_json(id) order by published_at desc,id) from public.evidence_shares where user_id=u),'[]'::jsonb));
end $$;
create function public.evidence_share_create(p_input jsonb,p_hash text,p_key text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();r public.evidence_share_requests%rowtype;v_hash text;v_payload jsonb;v_id uuid;begin
 if p_key is null or p_key !~ '^[a-zA-Z0-9_-]{8,120}$' or p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then raise exception 'RF_INVALID_INPUT';end if;
 v_hash:=encode(extensions.digest(p_input::text,'sha256'),'hex');
 select * into r from public.evidence_share_requests where user_id=u and request_key=p_key;if found then
 if r.payload_hash<>v_hash then raise exception 'RF_CONFLICT';end if;if r.share_id is null then raise exception 'RF_NOT_FOUND';end if;
 return jsonb_build_object('share',public.evidence_share_json(r.share_id),'created',false);end if;
 v_payload:=public.evidence_share_payload(p_input);
 if (select count(*) from public.evidence_shares where user_id=u)>=20 or (select count(*) from public.evidence_share_requests where user_id=u)>=2000 then raise exception 'RF_CONFLICT';end if;
 insert into public.evidence_shares(user_id,packet_id,input,payload,token_hash) values(u,(p_input->>'packetId')::uuid,p_input,v_payload,p_hash) returning id into v_id;
 insert into public.evidence_share_requests values(u,p_key,v_hash,v_id);
 return jsonb_build_object('share',public.evidence_share_json(v_id),'created',true);
end $$;
create function public.evidence_share_change(p_id uuid,p_expected integer,p_operation text,p_hash text default null,p_consent boolean default false) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();s public.evidence_shares%rowtype;v_payload jsonb;begin
 select * into s from public.evidence_shares where id=p_id and user_id=u for update;if not found then raise exception 'RF_NOT_FOUND';end if;
 if p_expected is null or p_expected<>s.revision then raise exception 'RF_CONFLICT';end if;
 if p_operation='revoke' then update public.evidence_shares set revoked_at=clock_timestamp(),token_hash=null,revision=revision+1 where id=p_id;
 elsif p_operation='rotate' then
  if p_consent is distinct from true or p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then raise exception 'RF_INVALID_INPUT';end if;
  v_payload:=public.evidence_share_payload(s.input);if v_payload<>s.payload then raise exception 'RF_CONFLICT';end if;
  update public.evidence_shares set token_hash=p_hash,revision=revision+1,revoked_at=null,published_at=clock_timestamp(),expires_at=clock_timestamp()+interval '7 days' where id=p_id;
 elsif p_operation='delete' then delete from public.evidence_shares where id=p_id;return jsonb_build_object('deleted',true);
 else raise exception 'RF_INVALID_INPUT';end if;
 return public.evidence_share_json(p_id);
end $$;
create function public.evidence_share_public(p_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare v jsonb;begin
 select payload||jsonb_build_object('publishedAt',published_at,'expiresAt',expires_at) into v from public.evidence_shares
 where token_hash=p_hash and revoked_at is null and expires_at>clock_timestamp() and public.identity_is_active(user_id);
 if v is null then raise exception 'RF_NOT_FOUND';end if;return v;
end $$;
create function public.evidence_share_source_privacy_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='profiles' then
  if new.status='inactive' then update public.evidence_shares set revoked_at=clock_timestamp(),token_hash=null,revision=revision+1 where user_id=old.user_id and revoked_at is null;end if;
 elsif tg_table_name='evidence' then
  update public.evidence_shares set revoked_at=clock_timestamp(),token_hash=null,revision=revision+1 where user_id=old.user_id and revoked_at is null;
 else
  if tg_op='DELETE' or new.evidence_url is distinct from old.evidence_url or new.completed is distinct from old.completed then
   update public.evidence_shares set revoked_at=clock_timestamp(),token_hash=null,revision=revision+1 where user_id=old.user_id and input->'projectIds' ? old.id::text and revoked_at is null;
  end if;
 end if;return case when tg_op='DELETE' then old else new end;
end $$;
create trigger evidence_share_evidence_delete before delete on public.evidence for each row execute function public.evidence_share_source_privacy_change();
create trigger evidence_share_owner_inactive before update of status on public.profiles for each row execute function public.evidence_share_source_privacy_change();
create trigger evidence_share_project_change before delete or update of evidence_url,completed on public.portfolio_projects for each row execute function public.evidence_share_source_privacy_change();
create trigger account_export_share_delete before delete on public.evidence_shares for each row execute function public.account_export_privacy_change();
alter function public.account_export_snapshot(uuid) rename to account_export_snapshot_before_shares;
create function public.account_export_snapshot(u uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare v jsonb:=public.account_export_snapshot_before_shares(u);begin
 return jsonb_set(v,'{data,evidenceShares}',coalesce((select jsonb_agg(public.evidence_share_json(id) order by published_at,id) from public.evidence_shares where user_id=u),'[]'::jsonb));
end $$;
revoke all on function public.evidence_share_payload(jsonb),public.evidence_share_json(uuid),public.evidence_share_list(),public.evidence_share_create(jsonb,text,text),public.evidence_share_change(uuid,integer,text,text,boolean),public.evidence_share_public(text),public.evidence_share_source_privacy_change(),public.account_export_snapshot(uuid),public.account_export_snapshot_before_shares(uuid) from public,anon,authenticated;
grant execute on function public.evidence_share_list(),public.evidence_share_create(jsonb,text,text),public.evidence_share_change(uuid,integer,text,text,boolean) to authenticated;
grant execute on function public.evidence_share_public(text) to anon,authenticated;
