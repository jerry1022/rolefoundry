-- Paid report holds are separate from free weekly reservations. A successful
-- identity task consumes one credit; failures and expired holds make it available again.
create table public.interview_credit_report_uses (
  task_id uuid primary key references public.identity_tasks(id) on delete cascade,
  order_id uuid not null references public.interview_credit_orders(id) on delete cascade,
  hold_until timestamptz not null
);
create index interview_credit_report_uses_order on public.interview_credit_report_uses(order_id);
alter table public.interview_credit_report_uses enable row level security;
revoke all on public.interview_credit_report_uses from public,anon,authenticated,service_role;

create function public.interview_credit_available_orders(p_user uuid,p_test boolean)
returns table(order_id uuid,available integer)
language sql stable security definer set search_path='' as $$
  select o.id, o.credits - usage.active
  from public.interview_credit_orders o
  cross join lateral (
    select count(*)::integer as active
    from public.interview_credit_report_uses h
    join public.identity_tasks t on t.id=h.task_id
    where h.order_id=o.id and (t.status='succeeded'
      or (t.status='running' and h.hold_until>statement_timestamp()))
  ) usage
  where o.user_id=p_user and o.test_mode=p_test and o.ordered_at is not null
    and o.refunded_at is null and o.credits>usage.active
  order by o.ordered_at,o.id
$$;

create function public.interview_credit_balance()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare owner_id uuid := public.identity_require_user();
begin
  return jsonb_build_object(
    'live',coalesce((select sum(available) from public.interview_credit_available_orders(owner_id,false)),0),
    'sandbox',coalesce((select sum(available) from public.interview_credit_available_orders(owner_id,true)),0)
  );
end $$;

-- Keep this shared gateway check in the same owner transaction as settlement.
create or replace function public.identity_task_authorized(p_task uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from public.identity_tasks t
    join public.profiles u on u.user_id=t.user_id
    join public.consents c on c.id=t.consent_id
    join public.consent_policies p on p.purpose=c.purpose and p.version=c.policy_version
    left join public.interview_credit_report_uses h on h.task_id=t.id
    left join public.interview_credit_orders o on o.id=h.order_id
    where t.id=p_task and t.status in ('queued','running') and u.status='active'
      and c.revoked_at is null
      and (h.task_id is null or (o.user_id=t.user_id and o.refunded_at is null
        and h.hold_until>statement_timestamp()))
  )
$$;

create function public.interview_claim_with_funding(p_id uuid,p_owner uuid,p_test boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  s public.interview_sessions%rowtype;
  task uuid; credit_order uuid; consent uuid;
  token uuid := gen_random_uuid();
  lease_end timestamptz := clock_timestamp()+interval '180 seconds';
  reservation jsonb; input_version text;
begin
  perform pg_advisory_xact_lock(hashtextextended('identity:'||p_owner::text,0));
  if not public.identity_is_active(p_owner) then raise exception 'RF_FORBIDDEN'; end if;
  select * into s from public.interview_sessions where id=p_id and user_id=p_owner for update;
  if not found then raise exception 'RF_NOT_FOUND'; end if;
  if s.state='completed' then return jsonb_build_object('completed',true); end if;
  if s.state='active' or s.lease_until>clock_timestamp() or s.attempts>=3 then
    raise exception 'RF_CONFLICT';
  end if;
  task := s.task_id;
  if exists(select from public.interview_credit_report_uses where task_id=task) then
    perform public.identity_fail_task(task,'infrastructure');
    task := null;
  end if;

  if task is null then
    input_version := s.id::text||':'||s.revision::text;
    begin
      reservation := public.identity_reserve_analysis(
        p_owner,'interview',s.id,input_version,'interview:'||input_version
      );
      task := (reservation->>'taskId')::uuid;
    exception when raise_exception then
      if sqlerrm<>'RF_QUOTA_EXCEEDED' or p_test is null then raise; end if;
      select order_id into credit_order
        from public.interview_credit_available_orders(p_owner,p_test) limit 1;
      if not found then raise; end if;
      select c.id into consent from public.consents c
        join public.consent_policies p on p.purpose=c.purpose and p.version=c.policy_version
        where c.user_id=p_owner and c.purpose='interview' and c.revoked_at is null;
      if not found then raise exception 'RF_CONSENT_REQUIRED'; end if;
      insert into public.identity_tasks (
        user_id,feature,resource_ref,input_version,idempotency_key,input_hash,consent_id,
        status,started_at
      ) values (
        p_owner,'interview',s.id,input_version,
        'interview-credit:'||input_version||':'||(s.attempts+1)::text,
        encode(extensions.digest(jsonb_build_object(
          'feature','interview','resource',s.id,'version',input_version
        )::text,'sha256'),'hex'),consent,'running',clock_timestamp()
      ) returning id into task;
      insert into public.interview_credit_report_uses(task_id,order_id,hold_until)
        values (task,credit_order,lease_end);
    end;
  end if;
  if credit_order is null then
    reservation := public.identity_start_task(task);
    if reservation->>'status'<>'running' then raise exception 'RF_CONSENT_REQUIRED'; end if;
  end if;
  if not public.identity_task_authorized(task) then raise exception 'RF_CONSENT_REQUIRED'; end if;
  update public.interview_sessions set state='generating',task_id=task,lease_token=token,
    lease_until=lease_end,attempts=attempts+1,error_code=null,updated_at=clock_timestamp()
    where id=p_id returning * into s;
  insert into public.interview_runs(id,session_id) values(token,s.id);
  return jsonb_build_object('session',public.interview_view(s),'taskId',task,'token',token);
end $$;

create or replace function public.interview_claim(p_id uuid,p_owner uuid) returns jsonb
language sql security definer set search_path='' as $$
  select public.interview_claim_with_funding(p_id,p_owner,null)
$$;

alter function public.interview_settle(uuid,uuid,uuid,jsonb,jsonb,text)
  rename to interview_settle_before_credits;
create function public.interview_settle(
  p_id uuid,p_owner uuid,p_token uuid,p_report jsonb,p_metadata jsonb,p_code text
) returns boolean language plpgsql security definer set search_path='' as $$
declare paid_task uuid; settled boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended('identity:'||p_owner::text,0));
  select s.task_id into paid_task from public.interview_sessions s
    join public.interview_credit_report_uses h on h.task_id=s.task_id
    where s.id=p_id and s.user_id=p_owner and s.lease_token=p_token
      and s.lease_until>clock_timestamp();
  settled := public.interview_settle_before_credits(p_id,p_owner,p_token,p_report,p_metadata,p_code);
  if paid_task is not null and (p_report is null or not settled)
      and exists(select from public.interview_sessions where id=p_id and state='sealed') then
    perform public.identity_fail_task(paid_task,'infrastructure');
    update public.interview_sessions set task_id=null where id=p_id;
  end if;
  return settled;
end $$;

revoke all on function public.interview_credit_available_orders(uuid,boolean),
  public.interview_credit_balance(),public.interview_claim_with_funding(uuid,uuid,boolean),
  public.interview_settle(uuid,uuid,uuid,jsonb,jsonb,text),public.interview_settle_before_credits(uuid,uuid,uuid,jsonb,jsonb,text)
  from public,anon,authenticated,service_role;
grant execute on function public.interview_credit_balance() to authenticated;
grant execute on function public.interview_claim_with_funding(uuid,uuid,boolean),
  public.interview_settle(uuid,uuid,uuid,jsonb,jsonb,text) to service_role;
