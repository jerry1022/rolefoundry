-- A bounded, genuinely chronological homepage feed; ordinary catalog pagination is unchanged.
create index if not exists catalog_recent_published on public.jobs(published_at desc,id) where status='published';
create function public.catalog_recent_jobs(p_limit integer default 6) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if p_limit is null or p_limit not between 1 and 12 then raise exception 'RF_INVALID_INPUT';end if;
 return (select coalesce(jsonb_agg(public.catalog_job_json(r.id) order by r.published_at desc,r.id),'[]'::jsonb)
 from (
  select j.id,j.published_at from public.jobs j
  join public.job_versions v on v.job_id=j.id and v.version=j.current_version
  where j.status='published' and j.published_at is not null and public.catalog_job_visible(j.id)
  and exists(select 1 from public.job_sources l join public.sources s on s.id=l.source_id
   where l.job_id=j.id and not s.is_demo and l.freshness<>'closed' and s.status='active'
   and public.catalog_valid_link(s.id,l.original_url)
   and s.permitted_fields @> public.catalog_required_fields(v.id))
  order by j.published_at desc,j.id limit p_limit
 )r);
end $$;
revoke all on function public.catalog_recent_jobs(integer) from public,anon,authenticated,service_role;
grant execute on function public.catalog_recent_jobs(integer) to anon,authenticated;
notify pgrst,'reload schema';
