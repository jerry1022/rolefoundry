# LunaRoute interview deployment review

Reviewed on 2026-12-03 for interview policy version `2026-12-01`, standard hosted
`deepseek-4.1-flash`, and only the `interview.report` / `interview.coach` purposes.
The live authenticated Models API reported `owned_by: lunaroute`, with
`openai_chat` and `json_schema` support. Its key was reused from the existing
server configuration and was never published. No OpenAI key is required.

[LunaRoute's inference policy](https://docs.lunaroute.com/concepts/zero-data-retention/)
states that hosted inference request/response bodies are processed without
retention while usage/billing metadata is kept. It distinguishes third-party
routes and artifact-producing features from standard hosted text inference.
[Service terms](https://www.lunaroute.com/terms/) were also reviewed. This is a
review of the provider's published statements, not an independent retention audit.
There is no BYOK traffic, upstream fallback, image/document artifact request or
Cybersecurity-program model in this deployed interview route.

[`releases/2026-12-03-lunaroute-approval.sql`](releases/2026-12-03-lunaroute-approval.sql)
records the explicit operator decision and identity audit, using a null operator
actor instead of impersonating an application administrator. The approval is for
one purpose/version/recipient; a future consent version starts unapproved. It
does not grant any user's consent, reserve allowance or generate a report.
Application administration still requires a verified administrator.

Account settings explain the submitted data and link the provider policy in
English, Traditional Chinese and Japanese. Owner consent is still required
through the normal verified-session flow. Revocation, active ownership, exact
task/input version, allowance and literal-evidence/schema checks remain enforced
before provider calls and before publication. The first real production owner's
stored report requires that owner to sign in, consent and submit their answers.
Synthetic schema/evidence probes are not represented as an owner's interview.

## Owner bootstrap

The operator helper only promotes an already verified, actually signed-in active
profile in an explicitly selected project. It refuses a missing owner and an
existing different administrator. It never writes to Auth or manufactures a
session. The initial invitation and SMTP configuration are separate setup steps.

```bash
node scripts/bootstrap-hosted-owner.mjs --project <project-ref> --email <owner-email> --check
node scripts/bootstrap-hosted-owner.mjs --project <project-ref> --email <owner-email> --apply
```

Actual inbox delivery and a successful owner sign-in must be verified separately;
SMTP TLS/authentication and an OTP endpoint's HTTP 200 do not prove either one.
