create function public.application_find_by_role(p_job uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid := public.application_private_lock();
  application_id uuid;
begin
  if p_job is null then raise exception 'RF_INVALID_INPUT'; end if;
  select a.id into application_id
  from public.applications a
  where a.user_id = owner_id and a.job_key = p_job
    and (a.job_snapshot->>'targetKind') is distinct from 'external'
  order by (a.stage <> 'Closed') desc, a.cycle desc
  limit 1;
  if application_id is null then return null; end if;
  return public.application_json(application_id);
end $$;

revoke execute on function public.application_find_by_role(uuid) from public, anon, authenticated;
grant execute on function public.application_find_by_role(uuid) to authenticated;
