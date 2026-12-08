-- Read only the authenticated owner's exact order in the configured sandbox merchant.
create function public.interview_credit_sandbox_confirmation(p_merchant text, p_transaction text)
returns text
language sql stable security definer set search_path='' as $$
  select coalesce((
    select case
      when o.refunded_at is not null then 'refunded'
      when o.ordered_at is not null then 'confirmed'
      else 'pending'
    end
    from public.interview_credit_orders o
    where o.user_id=(select public.identity_require_user())
      and o.merchant_scope=p_merchant and o.test_mode and o.transaction_id=p_transaction
  ), 'unknown')
$$;

revoke all on function public.interview_credit_sandbox_confirmation(text,text)
  from public,anon,authenticated,service_role;
grant execute on function public.interview_credit_sandbox_confirmation(text,text) to authenticated;
