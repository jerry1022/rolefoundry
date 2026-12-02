-- Clarify the existing version-bound approval rule; no new recipient or data use is authorized.
update public.consent_policies
set description=replace(description,'approved AI recipients','AI recipients approved for this policy version')
where purpose='interview' and version='2026-12-01';
