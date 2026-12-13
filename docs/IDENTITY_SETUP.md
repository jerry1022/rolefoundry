# Identity module setup

Module 01 implements invitation-only email OTP sign-in, verified sessions, member/admin authorization, purpose/version-specific consent, weekly quota reservations and audited refunds. It does not connect AI providers. [Module 02](PROFILE_SETUP.md) adds private preferences/evidence and an explicitly approved, limited demo importer; other career workspace data remains local.

## Local development

Requirements: Node.js 24, npm, Docker and free ports 54320–54324. Everything below uses an isolated project named `rolefoundry-identity`; email is delivered to its local Mailpit service, not external recipients.

```bash
npm ci
npm run identity:start
npx supabase migration up
npm run identity:invite -- developer@example.test
npm run identity:dev
```

Open `http://127.0.0.1:3200/account/`. Request a code and read the message in Mailpit at `http://127.0.0.1:54324`. Enter the code in the account page. The invitation is consumed only after Auth confirms the email and the profile transaction commits.

To bootstrap a local administrator, complete the first sign-in, then run:

```bash
npm run identity:invite -- developer@example.test --admin
```

Reload Account & privacy. Role changes come from the database, not email metadata or client state. The helper only accepts the ignored local stack configuration and refuses hosted database URLs.

```bash
npx playwright install chromium
npm run identity:test
npm run identity:stop
```

On GitHub Actions, an image pull failure during local Supabase startup can trigger
two retries after 15 and 45 seconds. A retry uses the same CLI, registry and
image versions. The retry event contains only a fixed reason, attempt and wait
time. Authentication failures, missing manifests, migration errors and health
checks stop startup immediately. The last attempt still has to succeed.
Local development uses a single attempt.

The integration suite creates and removes its own fixture users. It exercises actual GoTrue, PostgREST, PostgreSQL transactions/RLS and the production standalone Next.js account API. It uses the local mailbox for browser sign-in. The production build avoids interference between the test runner's file transforms and Next development hot reload. The test web server is owned by the runner and stopped afterward; the Supabase development volumes remain available until explicitly stopped.

Local test credentials are written with owner-only permissions to ignored `.local/identity-env.json`. Startup and web logs also stay under `.local`; do not publish those logs or copy the fixture credentials into a hosted deployment. `IDENTITY_TEST_PORT` and `IDENTITY_DEV_PORT` can override port 3200. Do not run multiple Next development servers against the same build directory simultaneously.

If startup fails, its public summary contains only a fixed diagnostic category, a recognized SQLSTATE and an explicitly named failed migration basename. Normal migration progress and waiting for health checks are not failure evidence. Later registry, network or container-health failures do not blame the last applied migration; unknown failures remain unknown. A database error with no explicitly named failed migration leaves that field null. Inspect `.local/identity-start.log` privately for the underlying cause; the summary does not replace the original log or make startup successful.

## Hosted Supabase and Next.js

Use a dedicated Supabase project and review/apply the migration in `supabase/migrations`. Do not apply it blindly to a project with unrelated `profiles` or other colliding tables. Configure these **server-side** environment variables in the hosting secret manager:

```text
ROLEFOUNDRY_IDENTITY_ENABLED=true
ROLEFOUNDRY_APP_ORIGIN=https://your-domain.example
SUPABASE_URL=<your Supabase project URL>
SUPABASE_ANON_KEY=<your publishable/anon API key>
SUPABASE_SERVICE_ROLE_KEY=<your server-only service-role API key>
```

Never prefix the service key with `NEXT_PUBLIC_`. Missing configuration fails closed with `503`; it never falls back to trusting the demo profile. Restart/rebuild after enabling identity so the account UI flag matches the server configuration. The app origin must be an exact origin without a path or trailing slash. HTTPS is required except for loopback development.

In Supabase Auth:

1. Enable email sign-in and email confirmation. Leave signup enabled so invited addresses can be created.
2. Enable the **Before User Created** PostgreSQL hook and select `public.identity_before_user_created`. This blocks bypassing the app to create an uninvited account directly through Auth.
3. Configure the confirmation and magic-link email templates to show `{{ .Token }}`; this implementation uses a code entered into a POST form, not credentials in callback URLs.
4. Set an appropriate OTP expiry, resend limits, global rate limits and production SMTP configuration. The larger limits in `supabase/config.toml` are local test settings, not production recommendations.

The application verifies sessions with `auth.getUser()` on each private API request, obtains the role from `profiles` and stores session cookies as HttpOnly/SameSite=Lax (Secure on HTTPS). Route Handlers refresh cookies; private API responses are `no-store`. No authorization decision uses `getSession()` payloads or `user_metadata.role`.

## First hosted administrator

There is no public first-user-is-admin endpoint. A trusted database operator first seeds an invitation through the Supabase SQL editor:

```sql
insert into public.invitations(email_hash, expires_at)
values (public.identity_email_hash('operator@example.test'), now() + interval '7 days');
```

The invited operator signs in and confirms their email. Then the database operator explicitly promotes that confirmed profile:

```sql
update public.profiles
set role = 'admin'
where user_id = (
  select id from auth.users
  where lower(email) = 'operator@example.test' and email_confirmed_at is not null
);
```

An administrator can use the account page or the [consolidated administrator workspace](ADMIN_WORKSPACE_SETUP.md) to invite members, schedule future quotas and record infrastructure-failure refunds. The same shared component now includes minimized paged invitation/quota records and unused-invitation revocation after the administration migration. These actions are reauthorized by the API and database even when the browser displays admin controls.

## API surface

All routes below are under `/api/v1/identity`:

| Method/path | Behavior |
| --- | --- |
| GET `/policies` | Public current consent descriptions and versions |
| POST `/signin` | Generic invitation-aware OTP response; resend throttle |
| POST `/verify` | Verify email code, atomically activate profile, set session cookies |
| POST `/signout` | Clear this device's session |
| GET `/session` | Current verified member/admin identity |
| GET/POST/DELETE `/consents` | Read, grant a current version, or revoke a purpose |
| GET `/usage` | Current UTC-week limits, reserved and consumed counts |
| GET `/tasks/{id}` | Owner-only task state; other/missing IDs both return 404 |
| GET `/admin/invitations` | Administrator-only minimized page of 20 invitation records; opaque cursor |
| POST `/admin/invitations/{id}/revoke` | Expire an unused invitation; redeemed conflicts; already expired is idempotent |
| GET `/admin/quota-policies` | Administrator-only page of 20 policies; exact decimal-string IDs |
| POST `/admin/invitations` | Create/reissue an unused invitation |
| POST `/admin/quota-policies` | Schedule a future Monday quota |
| POST `/admin/refunds` | Refund consumed infrastructure failures with an audit reason |
| GET/POST/DELETE `/admin/ai-recipients` | Administrator list, approve or revoke an [AI recipient](AI_GATEWAY_SETUP.md#identity-backed-authority-and-records) for the current consent version, with an audit reason |

Mutations require `Content-Type: application/json` and an `Origin` matching the configured app origin. Bodies are limited to 8 KiB and reject unknown fields. Invalid sessions use 401, disallowed actions 403, private/missing resources 404, conflicts 409 and exhausted analysis quotas 429. Request IDs and safe error codes are returned without raw provider messages.

## Domain and worker integration

Call `resolveActor` through the server identity service; never deserialize an actor from a request. `SupabaseIdentityService.reserveAnalysis` accepts only a verified actor. The calling domain must validate its resource ownership and immutable input version before requesting a reservation. There is deliberately no browser endpoint that creates arbitrary analysis work.

A single PostgreSQL transaction creates the task, reservation and durable outbox row. Reservation RPCs and worker transitions are granted only to the server service role. An owner-scoped advisory lock serializes budget changes, consent revocation and result publication. Initial limits are three assessment analyses and five resume analyses per Monday-based UTC week.

`IdentityWorkerGuard` starts work, checks authorization immediately before a provider call, and checks again when publishing a result. Unstarted work can be released; started work consumes budget. Only an administrator can refund a consumed infrastructure failure, with a reason and an immutable audit event. Revocation cannot recall an external call already made, but it prevents subsequent publication. Profile deactivation and hard deletion also prevent publication.

The identity durable outbox remains a handoff to module 12; the identity module does not itself execute an AI request. Module 05 separately runs fixed-choice grading through general tasks/pgmq with no external provider, so it requires neither provider consent nor AI allowance. Modules 02/05/08/11 must attach their own resource validation, result records and provider execution to these boundaries.

## Static demo compatibility

Pages and layouts use `.tsx`; dynamic Route Handlers use `route.ts`. The GitHub Pages export includes only `.tsx` routing entries, excluding server handlers, and forces the account UI into a clearly labeled demo state. Normal Next/Vercel builds include both extensions and the dynamic API. Both builds are checked; the static deployment never contains service credentials or a pretend authentication endpoint.

## References

- [Supabase server-side session verification](https://supabase.com/docs/guides/auth/server-side/creating-a-client)
- [Before User Created hook](https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook)
- [Email OTP](https://supabase.com/docs/guides/auth/auth-email-passwordless)

## Private data portability

The configured account screen now provides [sealed private account exports](ACCOUNT_DATA_SETUP.md), durable ZIP creation, owner download/removal and cleanup. It uses existing identity/worker settings plus the account export migration; no provider secret or analysis consent is required. [Self-service live deletion](ACCOUNT_DELETION_SETUP.md) now disables private access and sign-in, removes Auth/private data through persistent erasure tasks and offers private signed-out receipts. Off-host restore deletion replay remains pending.

## Consent purpose registry

Migration `20261114200000_consent_purpose_registry.sql` makes `consent_policies` the single list of analysis purposes. Quota policies, identity tasks and reservations reference it by foreign key, and the consent/quota/reservation functions check membership instead of hard-coded lists. Adding a purpose is therefore one reviewed policy row plus its default quota (and the matching `featureSchema` entry in `src/modules/identity/core.ts`).

The migration adds `matching` (policy `2026-11-24`, default 5 per UTC week) for [semantic role ranking through the AI gateway](AI_GATEWAY_SETUP.md). It is granted and revoked independently of resume analysis, and rule-based matching never requires it. Existing grants, tasks and reservations are unchanged.

Migration `20261114220000_consent_recipient_wording.sql` moves `assessment` and `resume` to policy version `2026-11-24`. Their text now refers to the AI recipients approved for that policy version instead of "the configured AI provider". As with any version change, existing grants no longer authorize new analyses until the owner consents again, and recipient approvals (bound to versions) start empty. `identity_policies` now returns each policy's approved `recipients`, and the account page lists them on each consent card, or says that nothing is sent when none are approved.
