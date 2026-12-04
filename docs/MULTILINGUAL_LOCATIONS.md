# Multilingual location search

The catalog's **Location** filter and personal radar recognize a small curated dictionary of English, Chinese and Japanese place names. For example, the Traditional Chinese and Japanese names for Singapore match a source location of `Singapore (Hybrid)`; the Traditional Chinese and Japanese names for Seoul match `Seoul`. The original source location remains visible.

The migration coordinates with catalog writers and advances the catalog revision, so an old pagination cursor must restart rather than mixing search semantics.

Aliases live in `src/modules/jobs/location-aliases.json`. The database migration contains the same bounded payload, with an equality test preventing drift. Integration tests exercise PostgreSQL's actual Unicode normalization and catalog results, including non-Latin names and fullwidth English input. A future dictionary change needs a new migration as well as a JSON update.

Known names match complete phrases: `US` recognizes `United States` but excludes `Australia`, `Russia` and `Austin`. Cities and countries are separate groups: searching for Japan does not infer Japan from a source saying only Tokyo. Korea alone is ambiguous and is not an alias for South Korea. Unknown names retain the catalog's existing substring search and the radar's existing phrase search. General keyword search is unchanged.

This is lexical search, not geocoding or a work eligibility decision. Remote work does not imply worldwide availability or work authorization. Missing geography, salary or permission facts remain unknown. No external geocoding service, AI call, credential or user location collection is added.

## Validation

- `npm test -- tests/unit/location-aliases.test.ts tests/unit/job-radar.test.ts`
- Apply `20261204090000_location_aliases.sql` to the isolated fixture database, then `npm run identity:test -- tests/identity/catalog.integration.test.ts tests/identity/job-radar.integration.test.ts`.
- After required CI passes, apply the exact reviewed migration to production and verify anonymous Chinese/Japanese location filters against genuine published roles. Local fixture jobs are never published to production.
