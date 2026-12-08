-- One-time interview report purchases. Only a trusted payment adapter can issue
-- checkout intents and record verified orders. No checkout or entitlement is enabled here.
create table public.interview_credit_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  request_key uuid not null,
  merchant_scope text not null check (merchant_scope ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
  price_id text not null check (price_id ~ '^pri_[a-z0-9]{26}$'),
  test_mode boolean not null,
  credits smallint not null check (credits between 1 and 20),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  subtotal_minor integer not null check (subtotal_minor > 0),
  created_at timestamptz not null,
  expires_at timestamptz not null check (expires_at > created_at),
  transaction_id text check (transaction_id ~ '^txn_[a-z0-9]{26}$'),
  ordered_at timestamptz,
  refunded_at timestamptz,
  unique (user_id, request_key),
  unique (merchant_scope, test_mode, transaction_id),
  check (ordered_at is null or transaction_id is not null),
  check (ordered_at is null or ordered_at >= created_at),
  check (refunded_at is null or (ordered_at is not null and refunded_at >= ordered_at))
);
create index interview_credit_orders_owner on public.interview_credit_orders(user_id, created_at desc, id desc);
alter table public.interview_credit_orders enable row level security;
revoke all on public.interview_credit_orders from public, anon, authenticated, service_role;

create function public.interview_credit_checkout_intent(
  p_user uuid, p_key uuid, p_merchant text, p_price text, p_test boolean,
  p_credits integer, p_currency text, p_subtotal integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  order_row public.interview_credit_orders%rowtype;
  started_at timestamptz;
begin
  if p_user is null or p_key is null or p_merchant is null or p_merchant !~ '^[a-z0-9][a-z0-9_-]{0,63}$'
    or p_price is null or p_price !~ '^pri_[a-z0-9]{26}$' or p_test is null
    or p_credits is null or p_credits not between 1 and 20 or p_currency is null
    or p_currency !~ '^[A-Z]{3}$' or p_subtotal is null or p_subtotal <= 0
  then raise exception 'RF_INVALID_INPUT'; end if;

  perform pg_advisory_xact_lock(hashtextextended('identity:' || p_user::text, 0));
  if not public.identity_is_active(p_user) then raise exception 'RF_FORBIDDEN'; end if;
  select * into order_row from public.interview_credit_orders
    where user_id=p_user and request_key=p_key;
  if found then
    if (order_row.merchant_scope, order_row.price_id, order_row.test_mode, order_row.credits,
        order_row.currency, order_row.subtotal_minor)
      is distinct from (p_merchant, p_price, p_test, p_credits, p_currency, p_subtotal)
      or order_row.expires_at <= clock_timestamp() or order_row.ordered_at is not null
    then raise exception 'RF_CONFLICT'; end if;
  else
    started_at := date_trunc('second', clock_timestamp());
    insert into public.interview_credit_orders (
      user_id, request_key, merchant_scope, price_id, test_mode, credits, currency,
      subtotal_minor, created_at, expires_at
    ) values (
      p_user, p_key, p_merchant, p_price, p_test, p_credits, p_currency,
      p_subtotal, started_at, started_at + interval '1 hour'
    ) returning * into order_row;
  end if;
  return jsonb_build_object('intentId', order_row.id, 'expiresAt', order_row.expires_at,
    'transactionId', order_row.transaction_id);
end $$;

-- Bind the transaction returned by Paddle's server API before showing checkout.
-- A webhook carrying the intent in client data is insufficient on its own.
create function public.interview_credit_bind_transaction(
  p_user uuid, p_intent uuid, p_transaction text
) returns text language plpgsql security definer set search_path='' as $$
declare order_row public.interview_credit_orders%rowtype;
begin
  if p_user is null or p_transaction is null or p_transaction !~ '^txn_[a-z0-9]{26}$'
  then raise exception 'RF_INVALID_INPUT'; end if;
  perform pg_advisory_xact_lock(hashtextextended('identity:' || p_user::text, 0));
  if not public.identity_is_active(p_user) then raise exception 'RF_FORBIDDEN'; end if;
  select * into order_row from public.interview_credit_orders where id=p_intent and user_id=p_user for update;
  if not found then raise exception 'RF_NOT_FOUND'; end if;
  if order_row.transaction_id is not null then
    if order_row.transaction_id is distinct from p_transaction then raise exception 'RF_CONFLICT'; end if;
    return order_row.transaction_id;
  end if;
  if order_row.expires_at <= clock_timestamp() then raise exception 'RF_CONFLICT'; end if;
  update public.interview_credit_orders set transaction_id=p_transaction where id=p_intent;
  return p_transaction;
exception when unique_violation then raise exception 'RF_CONFLICT';
end $$;

-- A verified provider snapshot may be delivered more than once or out of order.
-- A full refund is final for this receipt. A partial refund leaves the bundle in place.
create function public.interview_credit_record_order(
  p_intent uuid, p_merchant text, p_price text, p_test boolean, p_transaction text,
  p_currency text, p_subtotal integer, p_ordered_at timestamptz, p_refunded_at timestamptz
) returns text language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid;
  order_row public.interview_credit_orders%rowtype;
begin
  if p_transaction is null or p_transaction !~ '^txn_[a-z0-9]{26}$'
    or p_ordered_at is null or not isfinite(p_ordered_at)
    or p_ordered_at > clock_timestamp() + interval '2 minutes'
    or (p_refunded_at is not null and
      (not isfinite(p_refunded_at) or p_refunded_at < p_ordered_at
        or p_refunded_at > clock_timestamp() + interval '2 minutes'))
  then raise exception 'RF_INVALID_INPUT'; end if;

  select user_id into owner_id from public.interview_credit_orders where id=p_intent;
  if not found then return 'ignored'; end if;
  perform pg_advisory_xact_lock(hashtextextended('identity:' || owner_id::text, 0));
  select * into order_row from public.interview_credit_orders where id=p_intent for update;
  if not found then return 'ignored'; end if;
  if (order_row.merchant_scope, order_row.price_id, order_row.test_mode, order_row.currency,
      order_row.subtotal_minor) is distinct from (p_merchant, p_price, p_test, p_currency, p_subtotal)
    or p_ordered_at < order_row.created_at
    or order_row.transaction_id is distinct from p_transaction
    or (order_row.ordered_at is not null and order_row.ordered_at is distinct from p_ordered_at)
  then raise exception 'RF_CONFLICT'; end if;

  if order_row.ordered_at is null or (order_row.refunded_at is null and p_refunded_at is not null)
  then
    update public.interview_credit_orders set ordered_at=p_ordered_at,
      refunded_at=coalesce(refunded_at,p_refunded_at) where id=p_intent returning * into order_row;
  end if;
  return case when order_row.refunded_at is null then 'paid' else 'refunded' end;
end $$;

create function public.interview_credit_order_rows(p_user uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'testMode',o.test_mode, 'credits',o.credits, 'currency',o.currency,
    'subtotalMinor',o.subtotal_minor, 'orderedAt',o.ordered_at, 'refundedAt',o.refunded_at
  ) order by o.ordered_at desc,o.id desc),'[]'::jsonb)
  from public.interview_credit_orders o
  where o.user_id=p_user and o.ordered_at is not null
$$;

create function public.interview_credit_orders() returns jsonb
language sql stable security definer set search_path='' as $$
  select public.interview_credit_order_rows(public.identity_require_user())
$$;

alter function public.account_export_snapshot(uuid) rename to account_export_snapshot_before_interview_credits;
create function public.account_export_snapshot(u uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare payload jsonb := public.account_export_snapshot_before_interview_credits(u);
begin
  return jsonb_set(payload,'{data,interviewCreditOrders}',public.interview_credit_order_rows(u));
end $$;

revoke all on function public.interview_credit_checkout_intent(uuid,uuid,text,text,boolean,integer,text,integer),
  public.interview_credit_bind_transaction(uuid,uuid,text),
  public.interview_credit_record_order(uuid,text,text,boolean,text,text,integer,timestamptz,timestamptz),
  public.interview_credit_order_rows(uuid),public.interview_credit_orders(),
  public.account_export_snapshot(uuid),public.account_export_snapshot_before_interview_credits(uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.interview_credit_checkout_intent(uuid,uuid,text,text,boolean,integer,text,integer),
  public.interview_credit_bind_transaction(uuid,uuid,text),
  public.interview_credit_record_order(uuid,text,text,boolean,text,text,integer,timestamptz,timestamptz),
  public.account_export_snapshot(uuid) to service_role;
grant execute on function public.interview_credit_orders() to authenticated;
