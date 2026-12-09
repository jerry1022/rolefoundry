-- Owner-only receipt reads require an explicit payment environment.
create function public.interview_credit_confirmation(
  p_merchant text, p_transaction text, p_test boolean
) returns text
language sql stable security definer set search_path='' as $$
  select coalesce((
    select case
      when o.refunded_at is not null then 'refunded'
      when o.ordered_at is not null then 'confirmed'
      else 'pending'
    end
    from public.interview_credit_orders o
    where o.user_id=(select public.identity_require_user())
      and o.merchant_scope=p_merchant and o.test_mode=p_test and o.transaction_id=p_transaction
  ), 'unknown')
$$;

create function public.interview_credit_history(p_test boolean) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'credits',o.credits, 'currency',o.currency, 'subtotalMinor',o.subtotal_minor,
    'orderedAt',o.ordered_at, 'refundedAt',o.refunded_at
  ) order by o.ordered_at desc,o.id desc),'[]'::jsonb)
  from (
    select id, credits, currency, subtotal_minor, ordered_at, refunded_at
    from public.interview_credit_orders
    where user_id=(select public.identity_require_user()) and test_mode=p_test
      and ordered_at is not null
    order by ordered_at desc,id desc
    limit 20
  ) o
$$;

-- The existing checkout and history endpoints retain their sandbox-only API.
create or replace function public.interview_credit_sandbox_confirmation(
  p_merchant text, p_transaction text
) returns text
language sql stable security definer set search_path='' as $$
  select public.interview_credit_confirmation(p_merchant,p_transaction,true)
$$;

create or replace function public.interview_credit_sandbox_history() returns jsonb
language sql stable security definer set search_path='' as $$
  select public.interview_credit_history(true)
$$;

revoke all on function public.interview_credit_confirmation(text,text,boolean),
  public.interview_credit_history(boolean) from public,anon,authenticated,service_role;
grant execute on function public.interview_credit_confirmation(text,text,boolean),
  public.interview_credit_history(boolean) to authenticated;
