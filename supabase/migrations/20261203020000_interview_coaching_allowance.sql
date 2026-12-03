-- A full practice can use one role question set, five follow-ups and one report.
-- Keep the allowance bounded while permitting two complete coached practices.
insert into public.quota_policies(feature,effective_from,weekly_limit)
values('interview','2026-11-30T00:00:00Z',20);
