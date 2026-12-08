-- Paddle creates each API draft independently. A short lease keeps concurrent
-- requests for the same local intent from each asking Paddle to create a draft.
alter table public.interview_credit_orders
  add column provider_claim uuid,
  add column provider_claim_until timestamptz,
  add constraint interview_credit_provider_claim_pair
    check ((provider_claim is null) = (provider_claim_until is null));

create function public.interview_credit_begin_provider_checkout(p_user uuid, p_intent uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  order_row public.interview_credit_orders%rowtype;
  observed_at timestamptz;
begin
  if p_user is null or p_intent is null then raise exception 'RF_INVALID_INPUT'; end if;
  perform pg_advisory_xact_lock(hashtextextended('identity:' || p_user::text, 0));
  if not public.identity_is_active(p_user) then raise exception 'RF_FORBIDDEN'; end if;

  select * into order_row from public.interview_credit_orders
    where id=p_intent and user_id=p_user and test_mode for update;
  if not found then raise exception 'RF_NOT_FOUND'; end if;
  observed_at := clock_timestamp();
  if order_row.expires_at <= observed_at or order_row.ordered_at is not null
  then raise exception 'RF_CONFLICT'; end if;
  if order_row.transaction_id is not null
  then return jsonb_build_object('state','bound','transactionId',order_row.transaction_id); end if;
  if order_row.provider_claim_until > observed_at
  then raise exception 'RF_UNAVAILABLE'; end if;

  update public.interview_credit_orders
    set provider_claim=gen_random_uuid(), provider_claim_until=observed_at + interval '15 seconds'
    where id=p_intent returning * into order_row;
  return jsonb_build_object('state','claimed','claim',order_row.provider_claim);
end $$;

create function public.interview_credit_finish_provider_checkout(
  p_user uuid, p_intent uuid, p_claim uuid, p_transaction text
) returns text language plpgsql security definer set search_path='' as $$
declare order_row public.interview_credit_orders%rowtype;
begin
  if p_user is null or p_intent is null or p_claim is null or p_transaction is null
    or p_transaction !~ '^txn_[a-z0-9]{26}$'
  then raise exception 'RF_INVALID_INPUT'; end if;
  perform pg_advisory_xact_lock(hashtextextended('identity:' || p_user::text, 0));
  if not public.identity_is_active(p_user) then raise exception 'RF_FORBIDDEN'; end if;

  select * into order_row from public.interview_credit_orders
    where id=p_intent and user_id=p_user and test_mode for update;
  if not found then raise exception 'RF_NOT_FOUND'; end if;
  if order_row.provider_claim is distinct from p_claim or order_row.ordered_at is not null
    or order_row.expires_at <= clock_timestamp()
  then raise exception 'RF_CONFLICT'; end if;
  if order_row.transaction_id is null and order_row.provider_claim_until <= clock_timestamp()
  then raise exception 'RF_CONFLICT'; end if;
  return public.interview_credit_bind_transaction(p_user,p_intent,p_transaction);
end $$;

revoke all on function public.interview_credit_begin_provider_checkout(uuid,uuid),
  public.interview_credit_finish_provider_checkout(uuid,uuid,uuid,text)
  from public,anon,authenticated,service_role;
grant execute on function public.interview_credit_begin_provider_checkout(uuid,uuid),
  public.interview_credit_finish_provider_checkout(uuid,uuid,uuid,text) to service_role;
