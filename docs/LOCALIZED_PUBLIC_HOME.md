# Localized public landing URLs

The live catalog has public landing pages at `/` (English), `/zh-tw/` (Traditional Chinese)
and `/ja/` (Japanese). The localized hero and workflow explanation render on the server,
including when JavaScript is disabled. The compact opening cards retain the original title
language unless a matching reviewed Traditional Chinese translation exists; unreviewed
English summaries are omitted from localized landing cards. Full source content remains
available through the original link and public role page.

Each page has a self canonical URL, localized title/description, share metadata and reciprocal
absolute `hreflang` alternatives (including the English `x-default`). URLs come from the
configured public origin, never a request Host header or a private query string. The sitemap
includes the two public language paths and continues to exclude private workspace paths.
This follows Google's guidance on [language-specific URLs](https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites)
and [reciprocal language alternatives](https://developers.google.com/search/docs/specialty/international/localized-versions).
These tags describe published variants; tests do not establish external indexing or rankings.

An explicit language choice on a public landing page navigates to that language URL. The
URL's language synchronizes the shell and stored preference after hydration. No redirect is
inferred from a visitor's browser language. On private editing pages the existing in-place
language switch stays in place, preserving unsaved drafts. Locale links also work as ordinary
links without JavaScript.

All public landings share a bounded anonymous catalog read with up to six public, non-demo
openings. Each card pairs its original source link with the source's last successful
validation and any employer observation. The 7-day badge requires current validation on
that source and a recent employer listing when employer checking is configured. The
verified-roles link applies the same filter in the catalog. The roles stream independently
from the hero. The static demo excludes the `.ts` language
pages, their sitemap and all live API/role routes; its language controls keep the existing
local-state behavior.

Verification covers canonical/alternate construction, public-only navigation targets, raw
localized content before JavaScript, source-language attributes, URL/preference consistency,
mobile layout, zero private landing requests and retaining an anonymous JD draft across an
in-place language switch. Normal connected and static-export builds remain release gates.
