-- Explicit operator-reviewed deployment policy, separate from owner consent.
-- No administrator identity is fabricated. Application-based later edits still require an admin.
do $$
declare review_reason text:='Operator-assisted review 2026-12-03: GET https://gw.lunaroute.com/v1/models reports deepseek-4.1-flash owned_by=lunaroute with openai_chat/json_schema. Only standard LunaRoute-hosted interview.report/interview.coach routes; no BYOK, upstream fallback or Cybersecurity program. https://docs.lunaroute.com/concepts/zero-data-retention/ states inference bodies are not retained, billing metadata is retained, and third-party routes have separate terms. https://www.lunaroute.com/terms/ reviewed. Literal evidence/schema checks passed on synthetic inputs. Owner consent, active ownership and quota remain mandatory; no personal permission is granted here.';
begin
 if not exists(select 1 from public.consent_policies where purpose='interview' and version='2026-12-01') then raise exception 'RF_CONFLICT';end if;
 insert into public.ai_recipient_approvals(purpose,policy_version,recipient,reason)
 values('interview','2026-12-01','lunaroute',review_reason) on conflict do nothing;
 if found then insert into public.identity_audit(action,reason) values('ai.recipient_approved','Operator SQL: interview:2026-12-01:lunaroute. '||review_reason);end if;
end $$;
select purpose,policy_version,recipient,approved_at from public.ai_recipient_approvals where purpose='interview' and policy_version='2026-12-01' and recipient='lunaroute';
