-- A search-only revision preserves the planning revision when editorial translations change.
create table if not exists public.course_search_state(
 singleton boolean primary key default true check(singleton),revision bigint not null default 0 check(revision>=0)
);
insert into public.course_search_state(singleton) values(true) on conflict do nothing;
alter table public.course_search_state enable row level security;
revoke all on public.course_search_state from public,anon,authenticated;
grant all on public.course_search_state to service_role;

-- Search the full eligible published catalog, retaining the existing blank-query reader.
create or replace function public.learning_courses_search(
 p_q text default '',p_skill text default null,p_difficulty text default null,
 p_after uuid default null,p_revision bigint default null,p_dictionary bigint default null,p_search_revision bigint default null
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_revision bigint;v_dictionary bigint:=public.dictionary_current_version();v_data jsonb;
 v_last uuid;v_more boolean;v_skill text;v_query text;v_search_revision bigint;
begin
 if p_q is not null and length(p_q)>200 then raise exception 'RF_INVALID_INPUT';end if;
 v_query:=lower(btrim(regexp_replace(normalize(coalesce(p_q,''),NFKC),'\s+',' ','g')));
 if length(v_query)>200 or v_query~'[[:cntrl:]]' then raise exception 'RF_INVALID_INPUT';end if;
 select revision into v_revision from public.course_catalog_state where singleton;
 select revision into v_search_revision from public.course_search_state where singleton;
 if (p_after is not null and (p_revision is null or p_dictionary is null or p_search_revision is null))
 or (p_revision is not null and p_revision<>v_revision)
 or (p_dictionary is not null and p_dictionary<>v_dictionary)
 or (p_search_revision is not null and p_search_revision<>v_search_revision) then raise exception 'RF_CONFLICT';end if;
 if p_difficulty is not null and p_difficulty not in ('Beginner','Intermediate','Advanced','Unknown') then raise exception 'RF_INVALID_INPUT';end if;
 if p_skill is not null then v_skill:=public.dictionary_resolve_id(p_skill);if v_skill is null then raise exception 'RF_INVALID_INPUT';end if;end if;
 with eligible as materialized (
 select c.id,lower(normalize(
 coalesce(v.metadata->>'title','')||' '||coalesce(v.metadata->>'summary','')||' '||
 coalesce(v.metadata->>'format','')||' '||coalesce(v.metadata->>'language','')||' '||
 coalesce(v.metadata#>>'{practice,prompt}','')||' '||coalesce(v.metadata#>>'{practice,completionCriteria}','')||' '||
 coalesce((select string_agg(l.canonical_skill_id||' '||public.dictionary_search_terms(l.canonical_skill_id),' ') from public.course_skill_links l where l.course_version_id=v.id and l.kind='teaches'),'')||' '||
 coalesce((select string_agg(t.summary||' '||t.practice_prompt||' '||t.completion_criteria,' ') from public.course_version_translations t where t.course_version_id=v.id),'')
 ,NFKC)) as document
 from public.courses c join public.course_versions v on v.course_id=c.id and v.version=c.published_version
 where public.learning_course_visible(c.id)
 and (p_difficulty is null or v.metadata->>'difficulty'=p_difficulty)
 and (v_skill is null or exists(select 1 from public.course_skill_links l where l.course_version_id=v.id and l.kind='teaches' and l.canonical_skill_id=v_skill))
 ),candidates as (
 select id from eligible where not exists(
 select 1 from regexp_split_to_table(v_query,'\s+') term where term<>'' and position(term in document)=0)
 ),page as(select id from candidates where p_after is null or id>p_after order by id limit 21),
 shown as(select id from page order by id limit 20)
 select coalesce((select jsonb_agg(public.learning_course_json(id) order by id) from shown),'[]'::jsonb),
 (select id from shown order by id desc limit 1),(select count(*)>20 from page)
 into v_data,v_last,v_more;
 return jsonb_build_object('data',v_data,'lastId',case when v_more then v_last else null end,'revision',v_revision,'dictionaryVersion',v_dictionary,'searchRevision',v_search_revision);
end $$;
revoke all on function public.learning_courses_search(text,text,text,uuid,bigint,bigint,bigint) from public;
grant execute on function public.learning_courses_search(text,text,text,uuid,bigint,bigint,bigint) to anon,authenticated,service_role;

-- Reviewed searchable text changes must invalidate in-flight search pages. Author/notes
-- and historical-version cleanup do not change the searchable public document.
create or replace function public.learning_translation_search_revision() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_version uuid;v_previous uuid;
begin
 if TG_OP='UPDATE' then
  if (OLD.course_version_id,OLD.locale,OLD.summary,OLD.practice_prompt,OLD.completion_criteria,OLD.reviewed_at)
    is not distinct from (NEW.course_version_id,NEW.locale,NEW.summary,NEW.practice_prompt,NEW.completion_criteria,NEW.reviewed_at) then return null;end if;
 end if;
 v_version:=case when TG_OP='DELETE' then OLD.course_version_id else NEW.course_version_id end;
 v_previous:=case when TG_OP='UPDATE' then OLD.course_version_id else null end;
 if exists(select 1 from public.courses c join public.course_versions v on v.course_id=c.id and v.version=c.published_version where v.id in(v_version,v_previous)) then
  update public.course_search_state set revision=revision+1 where singleton;
 end if;
 return null;
end $$;
revoke all on function public.learning_translation_search_revision() from public,anon,authenticated;
drop trigger if exists learning_translation_search_changed on public.course_version_translations;
create trigger learning_translation_search_changed after insert or delete or update of course_version_id,locale,summary,practice_prompt,completion_criteria,reviewed_at
 on public.course_version_translations for each row execute function public.learning_translation_search_revision();

notify pgrst,'reload schema';
