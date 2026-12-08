-- A small owner-only view for the sandbox wallet. The existing full account
-- archive remains the way to export all retained purchases.
create function public.interview_credit_sandbox_history() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'credits',o.credits, 'currency',o.currency, 'subtotalMinor',o.subtotal_minor,
    'orderedAt',o.ordered_at, 'refundedAt',o.refunded_at
  ) order by o.ordered_at desc,o.id desc),'[]'::jsonb)
  from (
    select id, credits, currency, subtotal_minor, ordered_at, refunded_at
    from public.interview_credit_orders
    where user_id=(select public.identity_require_user()) and test_mode and ordered_at is not null
    order by ordered_at desc,id desc
    limit 20
  ) o
$$;

revoke all on function public.interview_credit_sandbox_history()
  from public,anon,authenticated,service_role;
grant execute on function public.interview_credit_sandbox_history() to authenticated;
