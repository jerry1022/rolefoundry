# Private interview state

The interview listing includes `ownerId`, derived from the server-verified actor. The workspace checks ownership when it loads, regains focus or becomes visible. A changed owner clears the selected session, answers, role context, saved-state references and request keys before the new owner's listing is loaded. Replacing the private child tree also discards voice-input buffers and local report controls.

Each asynchronous request is bound to its render's ownership generation and uses an abort controller. Responses from an obsolete generation cannot restore selected sessions or finish an old action. Autosave cleanup only releases its own in-flight promise, so a late completion cannot reset a new owner's save state. Older listing responses and errors cannot override a newer ownership check.

A verified authentication/access failure or unavailable session removes private interview state. Consent-required analysis errors, transient service failures and normal revision conflicts retain recoverable answers or transcripts. Reloading after access is restored uses the verified server listing; discarded local drafts are not recovered from another owner.

Validation uses isolated synthetic browser data and a local Supabase stack. Coverage includes 401/403 removal and recovery, a successful owner switch during a pending save/finish, retained drafts on 503, retained transcripts on consent-required 403, obsolete listing errors and existing conflict recovery. No real production interview is created or modified for these tests. This change does not alter AI providers, consent policy, quotas or backend row-level ownership enforcement.
