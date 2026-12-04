create table public.portfolio_projects (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references public.profiles(user_id) on delete cascade,
 packet_id uuid not null references public.application_packets(id) on delete cascade,requirement text not null check(length(requirement) between 1 and 1000),
 locale text not null check(locale in ('en','zh-TW','ja')),weekly_hours integer not null check(weekly_hours between 1 and 80),
 revision integer not null default 1 check(revision>0),completed jsonb not null default '[]'::jsonb,
 evidence_url text,note text not null default '' check(length(note)<=2000),created_at timestamptz not null default clock_timestamp()
);
create table public.portfolio_project_requests (
 user_id uuid not null references public.profiles(user_id) on delete cascade,request_key text not null,payload_hash text not null,
 project_id uuid references public.portfolio_projects(id) on delete set null,primary key(user_id,request_key)
);
alter table public.portfolio_projects enable row level security;
alter table public.portfolio_project_requests enable row level security;
revoke all on public.portfolio_projects,public.portfolio_project_requests from public,anon,authenticated;
create function public.portfolio_project_json(p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',p.id,'ownerId',p.user_id,'packetId',p.packet_id,'title',a.input->>'title','requirement',p.requirement,'locale',p.locale,'weeklyHours',p.weekly_hours,'revision',p.revision,'completed',p.completed,'evidenceUrl',p.evidence_url,'note',p.note,'createdAt',p.created_at)
 from public.portfolio_projects p join public.application_packets a on a.id=p.packet_id where p.id=p_id
$$;
create function public.portfolio_project_list() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();begin
 return jsonb_build_object('ownerId',u,'data',coalesce((select jsonb_agg(public.portfolio_project_json(id) order by created_at desc,id) from public.portfolio_projects where user_id=u),'[]'::jsonb));
end $$;
create function public.portfolio_project_create(p_input jsonb,p_key text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();r public.portfolio_project_requests%rowtype;p public.application_packets%rowtype;v_hash text;v_hours integer;v_id uuid;begin
 if p_key is null or p_key !~ '^[a-zA-Z0-9_-]{8,120}$' or not public.application_keys(p_input,array['packetId','requirement','locale'])
 or jsonb_typeof(p_input->'packetId') is distinct from 'string' or jsonb_typeof(p_input->'requirement') is distinct from 'string'
 or not public.application_text(p_input->>'requirement',1000,false) or jsonb_typeof(p_input->'locale') is distinct from 'string' or p_input->>'locale' not in ('en','zh-TW','ja') then raise exception 'RF_INVALID_INPUT';end if;
 v_hash:=encode(extensions.digest(p_input::text,'sha256'),'hex');
 select * into r from public.portfolio_project_requests where user_id=u and request_key=p_key;if found then
 if r.payload_hash<>v_hash then raise exception 'RF_CONFLICT';end if;if r.project_id is null then raise exception 'RF_NOT_FOUND';end if;return public.portfolio_project_json(r.project_id);end if;
 select * into p from public.application_packets where id=(p_input->>'packetId')::uuid and user_id=u;if not found then raise exception 'RF_NOT_FOUND';end if;
 if strpos(p.input->>'description',p_input->>'requirement')=0 then raise exception 'RF_INVALID_INPUT';end if;
 v_hours:=(public.profile_read()->>'weeklyHours')::integer;
 if coalesce(v_hours,0)=0 then raise exception 'RF_CONFLICT';end if;
 if (select count(*) from public.portfolio_projects where user_id=u)>=50 or (select count(*) from public.portfolio_project_requests where user_id=u)>=2000 then raise exception 'RF_CONFLICT';end if;
 insert into public.portfolio_projects(user_id,packet_id,requirement,locale,weekly_hours) values(u,p.id,p_input->>'requirement',p_input->>'locale',v_hours) returning id into v_id;
 insert into public.portfolio_project_requests values(u,p_key,v_hash,v_id);return public.portfolio_project_json(v_id);
 exception when invalid_text_representation then raise exception 'RF_INVALID_INPUT';end $$;
create function public.portfolio_project_edit(p_id uuid,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();p public.portfolio_projects%rowtype;v_url text;begin
 select * into p from public.portfolio_projects where id=p_id and user_id=u for update;if not found then raise exception 'RF_NOT_FOUND';end if;
 if not public.application_keys(p_data,array['expectedRevision','completed','evidenceUrl','note']) or jsonb_typeof(p_data->'expectedRevision') is distinct from 'number'
 or jsonb_typeof(p_data->'note') is distinct from 'string' or not public.application_text(p_data->>'note',2000)
 or jsonb_typeof(p_data->'completed') is distinct from 'array' or jsonb_typeof(p_data->'evidenceUrl') not in ('string','null') then raise exception 'RF_INVALID_INPUT';end if;
 if jsonb_array_length(p_data->'completed')>3 or exists(select 1 from jsonb_array_elements(p_data->'completed') x where jsonb_typeof(x)<>'string' or x#>>'{}' not in ('baseline','evaluation','readme'))
 or (select count(*)<>count(distinct x) from jsonb_array_elements(p_data->'completed') x) then raise exception 'RF_INVALID_INPUT';end if;
 v_url:=p_data->>'evidenceUrl';if v_url is not null and (length(v_url)>2048 or v_url !~ '^https://[^/@[:space:]]+([/?#][^[:space:]]*)?$') then raise exception 'RF_INVALID_INPUT';end if;
 if p_data->'expectedRevision'<>to_jsonb(p.revision) then raise exception 'RF_CONFLICT';end if;
 update public.portfolio_projects set revision=revision+1,completed=p_data->'completed',evidence_url=v_url,note=p_data->>'note' where id=p_id;return public.portfolio_project_json(p_id);
end $$;
create function public.portfolio_project_delete(p_id uuid,p_expected integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.application_private_lock();p public.portfolio_projects%rowtype;begin
 select * into p from public.portfolio_projects where id=p_id and user_id=u for update;if not found then raise exception 'RF_NOT_FOUND';end if;
 if p_expected is null or p_expected<>p.revision then raise exception 'RF_CONFLICT';end if;delete from public.portfolio_projects where id=p_id;return jsonb_build_object('deleted',true);
end $$;
create trigger account_export_project_delete before delete on public.portfolio_projects for each row execute function public.account_export_privacy_change();
alter function public.account_export_snapshot(uuid) rename to account_export_snapshot_before_projects;
create function public.account_export_snapshot(u uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare v jsonb:=public.account_export_snapshot_before_projects(u);begin
 return jsonb_set(v,'{data,portfolioProjects}',coalesce((select jsonb_agg(public.portfolio_project_json(id) order by created_at,id) from public.portfolio_projects where user_id=u),'[]'::jsonb));
end $$;
revoke all on function public.portfolio_project_json(uuid),public.portfolio_project_list(),public.portfolio_project_create(jsonb,text),public.portfolio_project_edit(uuid,jsonb),public.portfolio_project_delete(uuid,integer),public.account_export_snapshot(uuid),public.account_export_snapshot_before_projects(uuid) from public,anon,authenticated;
grant execute on function public.portfolio_project_list(),public.portfolio_project_create(jsonb,text),public.portfolio_project_edit(uuid,jsonb),public.portfolio_project_delete(uuid,integer) to authenticated;
