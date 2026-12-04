# Reviewed visitor access requests

Implementation is in progress on the feature branch. The database and HTTP boundary are implemented locally; the public form, administration interface and background mail delivery must be completed before deployment.

The existing invitation-only membership boundary remains authoritative. An opted-in contact request contains an email address, interface language and the accepted request-notice version. It does not create an Auth user, profile, invitation, AI task or allowance. Intake returns the same generic receipt for new, duplicate, invited and already registered addresses. An Auth row without a member profile is not treated as completed membership.

Only verified administrators can list contact requests or review them. Approval atomically creates a seven-day invitation and queues one invitation message. Repeated or stale review revisions conflict. Rejecting a request immediately removes its contact address. The requesting email remains unverified until the existing email OTP sign-in succeeds; user-entered addresses are not evidence of identity.

Contact records expire after fourteen days; security counters expire after two days. Pruning is implemented in the database and must be connected to the existing scheduled worker before the feature is released. The queue rechecks invitation validity before SMTP, cancels revoked/redeemed invitations, retries known pre-DATA failures within a three-attempt bound, and leaves uncertain SMTP outcomes for an explicit administrator decision. Invitation mail begins are separately capped at fifty per UTC day.

Public intake has a three-attempt fixed hourly IP bucket, a hundred-attempt UTC-day global cap and a retained-record cap. It stores a domain-separated HMAC of the edge address rather than the raw IP. This deployment relies on Vercel's overwritten [request headers](https://vercel.com/docs/headers/request-headers). Other public hosts use a conservative shared bucket; only loopback development origins accept fixture address overrides. Invalid or missing edge addresses on Vercel fail closed.

The new public POST uses the existing configured origin check, strict JSON with a 1 KiB limit and no-store responses. Administration has a bounded twenty-row cursor, derives the reviewing owner from the verified actor and never returns rate keys, email hashes or delivery tokens. Recipients come from the approved stored request, not an administrator-supplied replacement address. Neither request submission nor release verification sends production test mail.

Remaining release work: implement and validate the three-language visitor form and private administration queue; connect the SMTP sender and automatic pruning; exercise delivery success/failure and OTP activation with isolated local fixtures; verify static-demo behavior; then run exact-head CI, apply the reviewed migration, deploy and perform production read-only checks.
