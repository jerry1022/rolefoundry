-- Add reviewed Japanese course notes alongside Traditional Chinese for exact course versions.
alter table public.course_version_translations
  drop constraint course_version_translations_locale_check,
  add constraint course_version_translations_locale_check check (locale in ('zh-TW', 'ja'));

create or replace function public.learning_course_translate(p_course uuid, p_version uuid, p_locale text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := public.learning_admin_lock(); v_version uuid;
begin
  select v.id into v_version from public.courses c join public.course_versions v on v.course_id = c.id and v.version = c.published_version
    where c.id = p_course and not c.retired;
  if not found then raise exception 'RF_NOT_FOUND'; end if;
  -- Review applies to the version the administrator saw; a newer publication must be reviewed again.
  if p_version is distinct from v_version then raise exception 'RF_CONFLICT'; end if;
  if p_locale is null or p_locale not in ('zh-TW', 'ja') or jsonb_typeof(p_data) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(p_data)) <> 4
    or not p_data ?& array['summary', 'practicePrompt', 'completionCriteria', 'reviewNote']
    or exists (select 1 from jsonb_each(p_data) e where jsonb_typeof(e.value) <> 'string')
    or length(btrim(p_data->>'summary')) not between 1 and 2000
    or length(btrim(p_data->>'practicePrompt')) not between 1 and 1000
    or length(btrim(p_data->>'completionCriteria')) not between 1 and 1000
    or length(btrim(p_data->>'reviewNote')) not between 1 and 1000
  then raise exception 'RF_INVALID_INPUT'; end if;
  insert into public.course_version_translations(course_version_id, locale, summary, practice_prompt, completion_criteria, review_note, reviewed_by)
  values (v_version, p_locale, btrim(p_data->>'summary'), btrim(p_data->>'practicePrompt'), btrim(p_data->>'completionCriteria'), btrim(p_data->>'reviewNote'), v_actor)
  on conflict (course_version_id, locale) do update set summary = excluded.summary, practice_prompt = excluded.practice_prompt,
    completion_criteria = excluded.completion_criteria, review_note = excluded.review_note, reviewed_by = excluded.reviewed_by, reviewed_at = now();
  insert into public.course_audit(actor_id, action, resource_id, reason) values (v_actor, 'course.translated', p_course, btrim(p_data->>'reviewNote'));
  return jsonb_build_object('id', p_course, 'versionId', v_version, 'locale', p_locale);
end $$;

create or replace function public.learning_course_untranslate(p_course uuid, p_version uuid, p_locale text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := public.learning_admin_lock();
begin
  if p_locale is null or p_locale not in ('zh-TW', 'ja')
    or p_reason is null or length(btrim(p_reason)) not between 1 and 1000
  then raise exception 'RF_INVALID_INPUT'; end if;
  delete from public.course_version_translations t using public.course_versions v
    where t.course_version_id = v.id and v.course_id = p_course and v.id = p_version and t.locale = p_locale;
  if not found then raise exception 'RF_NOT_FOUND'; end if;
  insert into public.course_audit(actor_id, action, resource_id, reason) values (v_actor, 'course.translation_removed', p_course, btrim(p_reason));
end $$;
