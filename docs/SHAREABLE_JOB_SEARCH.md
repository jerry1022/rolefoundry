# Shareable public job search

Connected `/jobs/` URLs retain the public keyword, track, specialization, workplace,
location and level filters. A bookmarked or shared link queries the current public catalog,
initializes its controls consistently and renders matching roles before JavaScript runs.
It is not a frozen snapshot of a particular publication revision.

The parser reuses catalog validation and normalization, rejects duplicate or invalid
supported parameters, and ignores unsupported parameters. Invalid links recover explicitly
with an unfiltered public catalog. URL generation includes only the six public fields;
private saved-role state, owner IDs, matching results, page cursors and limits are excluded.
Native GET form fields use the same recipe. Public sources and role detail links remain
usable without JavaScript. The connected public search alone does not wait for browser-only
demo workspace initialization; other editing pages retain their existing initialization
barrier. Private actions continue to require server-side authorization.

Client-side searches update browser history while retaining the local role-comparison
selection across filters. Back/forward restores controls and results, reload reads fresh
results, language selection keeps the recipe, and reset returns to the unfiltered URL.
A full reload intentionally does not preserve the ephemeral comparison selection.

Filtered and invalid search pages are noindex with a canonical unfiltered catalog URL;
individual public role pages retain their own indexing rules. The static demo still builds
without reading dynamic search parameters and uses its existing fictional local catalog.

## Validation

- Unit cases cover normalization, bounds, duplicate/unknown parameters and exclusion of
  cursors/private state from generated links.
- Real-stack browser cases cover native no-JavaScript GET search and invalid-link recovery,
  retained initialization protection on an editing page, SSR canonical/noindex metadata,
  history/reload/reset, cross-filter comparison selection, trilingual mobile and zero writes.
- Normal and static builds validate the live and demo branches separately.
- Production checks use genuine published roles and read-only navigation only.
