-- Only explicitly curated text and links can be published. No private evidence
-- or transcript is read by the public function. Revocation rotates the URL token.
create table public.profile_showcases (
 user_id uuid primary key references public.profiles(user_id) on delete cascade,
 revision integer not null default 1, content jsonb not null,
 published boolean not null default false, token uuid not null unique default gen_random_uuid(),
 updated_at timestamptz not null default clock_timestamp(),
 check(jsonb_typeof(content)='object' and octet_length(content::text)<40000)
);
alter table public.profile_showcases enable row level security;
revoke all on public.profile_showcases from public,anon,authenticated;
grant all on public.profile_showcases to service_role;
create function public.profile_showcase_view(s public.profile_showcases) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('revision',s.revision,'content',s.content,'published',s.published,'token',case when s.published then s.token else null end)
$$;
create function public.profile_showcase_read() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.interview_lock();s public.profile_showcases%rowtype;begin
 select * into s from public.profile_showcases where user_id=u;
 if not found then return jsonb_build_object('revision',0,'content',null,'published',false,'token',null);end if;
 return public.profile_showcase_view(s);
end $$;
create function public.profile_showcase_save(p_input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.interview_lock();s public.profile_showcases%rowtype;c jsonb:=p_input->'content';p jsonb;v text;begin
 select * into s from public.profile_showcases where user_id=u for update;
 if coalesce(s.revision,0) is distinct from (p_input->>'expectedRevision')::integer then raise exception 'RF_CONFLICT';end if;
 if jsonb_typeof(c)<>'object' or octet_length(c::text)>=40000 or c is null
 or jsonb_typeof(c->'title') is distinct from 'string' or length(btrim(c->>'title')) not between 1 and 120
 or jsonb_typeof(c->'bio') is distinct from 'string' or length(c->>'bio')>2000
 or jsonb_typeof(c->'skills') is distinct from 'array' or jsonb_array_length(c->'skills')>9
 or jsonb_typeof(c->'projects') is distinct from 'array' or jsonb_array_length(c->'projects')>12
 or jsonb_typeof(p_input->'publish') is distinct from 'boolean'
 or exists(select 1 from jsonb_object_keys(c) k where k not in ('title','bio','skills','projects')) then raise exception 'RF_INVALID_INPUT';end if;
 for v in select jsonb_array_elements_text(c->'skills') loop
  if v not in ('python','sql','prompting','rag','evaluation','agents','product','automation','content') then raise exception 'RF_INVALID_INPUT';end if;
 end loop;
 for p in select value from jsonb_array_elements(c->'projects') loop
  if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(p->'title') is distinct from 'string' or length(btrim(p->>'title')) not between 1 and 160
  or jsonb_typeof(p->'summary') is distinct from 'string' or length(p->>'summary')>1000
  or jsonb_typeof(p->'url') is distinct from 'string' or length(p->>'url')>2048
  or p->>'url' !~ '^https://[^/@[:space:]]+([/:?#]|$)' or split_part(substring(p->>'url' from 9),'/',1) like '%@%'
  or exists(select 1 from jsonb_object_keys(p) k where k not in ('title','summary','url')) then raise exception 'RF_INVALID_INPUT';end if;
 end loop;
 insert into public.profile_showcases(user_id,revision,content,published) values(u,1,c,(p_input->>'publish')::boolean)
 on conflict(user_id) do update set revision=profile_showcases.revision+1,content=excluded.content,published=excluded.published,
 token=case when excluded.published and profile_showcases.published then profile_showcases.token else gen_random_uuid() end,updated_at=clock_timestamp() returning * into s;
 return public.profile_showcase_view(s);
end $$;
create function public.profile_showcase_public(p_token uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select s.content from public.profile_showcases s where s.token=p_token and s.published and public.identity_is_active(s.user_id)
$$;
revoke all on function public.profile_showcase_read(),public.profile_showcase_save(jsonb),public.profile_showcase_view(public.profile_showcases),public.profile_showcase_public(uuid) from public,anon,authenticated;
grant execute on function public.profile_showcase_read(),public.profile_showcase_save(jsonb) to authenticated,service_role;
grant execute on function public.profile_showcase_public(uuid) to anon,authenticated,service_role;
alter function public.account_export_snapshot(uuid) rename to account_export_snapshot_before_showcase;
create function public.account_export_snapshot(u uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin return public.account_export_snapshot_before_showcase(u)||jsonb_build_object('showcase',
 (select public.profile_showcase_view(s) from public.profile_showcases s where user_id=u));end $$;
revoke all on function public.account_export_snapshot(uuid),public.account_export_snapshot_before_showcase(uuid) from public,anon,authenticated;
grant execute on function public.account_export_snapshot(uuid),public.account_export_snapshot_before_showcase(uuid) to service_role;
