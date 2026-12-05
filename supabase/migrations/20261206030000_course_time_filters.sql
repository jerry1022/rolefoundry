-- Filter eligible published resources by their full or independent practice duration before pagination.
create or replace function public.learning_courses_search(
 p_time text, p_q text default '',p_skill text default null,p_difficulty text default null,
 p_after uuid default null,p_revision bigint default null,p_dictionary bigint default null,p_search_revision bigint default null
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_revision bigint;v_dictionary bigint:=public.dictionary_current_version();v_data jsonb;
 v_last uuid;v_more boolean;v_skill text;v_query text;v_search_revision bigint;
begin
 if p_time is not null and p_time not in ('practice-30','course-120','course-360') then
  raise exception 'RF_INVALID_INPUT';
 end if;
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
 select c.id,case when v_query='' then '' else lower(normalize(
 coalesce(v.metadata->>'title','')||' '||coalesce(v.metadata->>'summary','')||' '||
 coalesce(v.metadata->>'format','')||' '||coalesce(v.metadata->>'language','')||' '||
 coalesce(v.metadata#>>'{practice,prompt}','')||' '||coalesce(v.metadata#>>'{practice,completionCriteria}','')||' '||
 coalesce((select string_agg(l.canonical_skill_id||' '||public.dictionary_search_terms(l.canonical_skill_id),' ') from public.course_skill_links l where l.course_version_id=v.id and l.kind='teaches'),'')||' '||
 coalesce((select string_agg(t.summary||' '||t.practice_prompt||' '||t.completion_criteria,' ') from public.course_version_translations t where t.course_version_id=v.id),'')
 ,NFKC)) end as document
 from public.courses c join public.course_versions v on v.course_id=c.id and v.version=c.published_version
 where public.learning_course_visible(c.id)
 and (p_difficulty is null or v.metadata->>'difficulty'=p_difficulty)
 and case p_time
  when 'practice-30' then (v.metadata#>>'{practice,minutes}')::integer <= 30
  when 'course-120' then coalesce((v.metadata->>'officialMinutes')::integer,(v.metadata->>'editorialMinutes')::integer) <= 120
  when 'course-360' then coalesce((v.metadata->>'officialMinutes')::integer,(v.metadata->>'editorialMinutes')::integer) <= 360
  else true
 end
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

-- Keep the existing named parameters and cursor contract for older clients.
create or replace function public.learning_courses_search(
 p_q text default '',p_skill text default null,p_difficulty text default null,
 p_after uuid default null,p_revision bigint default null,p_dictionary bigint default null,p_search_revision bigint default null
) returns jsonb language sql stable security invoker set search_path='' as $$
 select public.learning_courses_search(null::text,p_q,p_skill,p_difficulty,p_after,p_revision,p_dictionary,p_search_revision)
$$;

revoke all on function public.learning_courses_search(text,text,text,text,uuid,bigint,bigint,bigint) from public;
grant execute on function public.learning_courses_search(text,text,text,text,uuid,bigint,bigint,bigint) to anon,authenticated,service_role;
notify pgrst,'reload schema';
