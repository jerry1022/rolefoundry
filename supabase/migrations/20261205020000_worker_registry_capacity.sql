-- Keep the presence registry bounded without rejecting a new worker because
-- old, stopped workers occupy every slot.
create or replace function public.worker_report(
  p_worker uuid, p_kinds text[], p_seconds integer, p_concurrency integer, p_state text
) returns void language plpgsql security definer set search_path='' as $$
declare
  v_now timestamptz;
  v_needed integer;
  v_removed integer;
begin
  if p_worker is null or p_seconds is null or p_seconds not between 5 and 300
    or p_concurrency is null or p_concurrency not between 1 and 8
    or p_state is null or p_state not in ('active','draining','stopped')
    or coalesce(cardinality(p_kinds),0) not between 1 and 20
    or exists (
      select 1 from unnest(p_kinds) kind where kind is null or kind not in (
        'assessment.grade','matches.refresh','learning.plan','resume.parse','resume.revise',
        'resume.export','catalog.import','catalog.fetch','account.delete','account.export'
      )
    )
    or cardinality(p_kinds)<>(select count(distinct kind) from unnest(p_kinds) kind)
  then raise exception 'RF_INVALID_INPUT'; end if;

  perform pg_advisory_xact_lock(hashtextextended('workers:registry',0));
  v_now := clock_timestamp();
  delete from public.worker_instances
    where last_seen_at<v_now-interval '30 days'
      or (state='stopped' and last_seen_at<v_now-interval '7 days');

  if exists (
    select 1 from public.worker_instances where id=p_worker
      and ((state='stopped' and p_state<>'stopped') or (state='draining' and p_state='active'))
  ) then raise exception 'RF_CONFLICT'; end if;

  if not exists (select 1 from public.worker_instances where id=p_worker) then
    select greatest(count(*)-999,0) into v_needed from public.worker_instances;
    if v_needed>0 then
      -- A ten-minute grace period exceeds both the maximum worker lease and the
      -- presence RPC deadline, retaining terminal state through late reports.
      delete from public.worker_instances where id in (
        select id from public.worker_instances
        where state='stopped' and last_seen_at<v_now-interval '10 minutes'
        order by last_seen_at,id
        limit v_needed
      );
      get diagnostics v_removed = row_count;
      if v_removed<v_needed then raise exception 'RF_CONFLICT'; end if;
    end if;
  end if;

  insert into public.worker_instances(id,kinds,lease_seconds,concurrency,state)
    values(p_worker,p_kinds,p_seconds,p_concurrency,p_state)
  on conflict(id) do update set kinds=p_kinds,lease_seconds=p_seconds,
    concurrency=p_concurrency,state=p_state,last_seen_at=v_now;
end $$;
