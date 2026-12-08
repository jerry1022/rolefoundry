create index interview_sessions_recent on public.interview_sessions (created_at);

-- Keep the original RPC available for app versions deployed before this migration.
create function public.gateway_usage_report_with_interviews(p_days integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  -- The original report checks administrator access and validates p_days.
  v_report jsonb := public.gateway_usage_report(p_days);
  v_since timestamptz := (v_report->>'since')::timestamptz;
begin
  return v_report || jsonb_build_object('interviews', (
    select jsonb_build_object(
      'started', count(*),
      -- Match the answer threshold for sealing a session and include every later stage.
      'answered', count(*) filter (where case
        when s.state <> 'active' then true
        else exists (select 1 from jsonb_each_text(s.answers) a where length(btrim(a.value)) >= 4)
      end),
      'submitted', count(*) filter (where s.state <> 'active'),
      'reported', count(*) filter (where s.state = 'completed')
    )
    from public.interview_sessions s
    where s.created_at >= v_since
  ));
end $$;

revoke all on function public.gateway_usage_report_with_interviews(integer) from public, anon, service_role;
grant execute on function public.gateway_usage_report_with_interviews(integer) to authenticated;
