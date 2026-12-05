# Radar account precondition

Personal radar changes bind the rendered account to the verified HTTP actor. The browser sends `expectedOwnerId` alongside each save, clear and review operation. The route validates an optional UUID, rejects an account mismatch with 401 and private no-store headers before calling `job_radar_change`, and removes this transport metadata before the RPC. Legacy callers may omit it; the database continues to derive ownership from authentication and enforce revisions.

The UI captures the owner from the rendered radar state, verifies response ownership, and invalidates older private reads when a change starts or access is lost. A late read cannot restore a previously cleared account's private preferences. An anonymous draft remains usable when its initial unauthorized read arrives late.

This is an additive HTTP contract. No migration, provider setting or automatic preference change is required. The account guard covers radar preferences and review time; it does not replace ownership checks in other modules.

Validation uses genuine loopback fixture accounts: render A, switch browser cookies to B without refreshing, then attempt to save A's draft. The baseline wrote the draft to B when both revisions were zero. The fixed request is denied and B stays unchanged. Equal-revision save, clear and review requests are checked separately, along with a delayed A read, same-owner saves/reloads and legacy request compatibility. Production verification is anonymous and read-only.
