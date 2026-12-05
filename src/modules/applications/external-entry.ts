import type { JobQuery } from "../jobs/model";
import { jobSearchFields, jobSearchHref, jobSearchQuery } from "../jobs/search-link";
import { externalTrackSchema, type ExternalTrackInput } from "./model";

export const externalTrackerHref = "/applications/?add=external";
export const externalTrackerSignInHref = "/account/?returnExternalRole=1";

const draftPrefix = "#external-role?";
const maxDraftHashLength = 8192;
const draftFields = new Set(["title", "company", "url"]);

export function externalRoleDraftFromHash(hash: string): ExternalTrackInput | null {
  if (!hash.startsWith(draftPrefix) || hash.length > maxDraftHashLength) return null;
  const params = new URLSearchParams(hash.slice(draftPrefix.length));
  if ([...params.keys()].some((key) => !draftFields.has(key) || params.getAll(key).length !== 1))
    return null;
  const parsed = externalTrackSchema.safeParse({
    title: params.get("title"),
    company: params.get("company"),
    externalUrl: params.get("url"),
  });
  return parsed.success ? parsed.data : null;
}

function appendDraftHash(href: string, draft: ExternalTrackInput | null) {
  if (!draft) return href;
  const fields = new URLSearchParams({ title: draft.title, company: draft.company });
  if (draft.externalUrl) fields.set("url", draft.externalUrl);
  const hash = draftPrefix + fields.toString();
  return hash.length <= maxDraftHashLength ? href + hash : href;
}

export function externalTrackerDraftHref(input: ExternalTrackInput) {
  const parsed = externalTrackSchema.safeParse(input);
  return appendDraftHash(externalTrackerHref, parsed.success ? parsed.data : null);
}

function appendCatalogSearch(href: string, query: JobQuery | null) {
  if (!query) return href;
  const filters = new URLSearchParams(jobSearchHref(query).slice("/jobs/".length));
  return `${href}&from=job-search${filters.size ? "&" + filters : ""}`;
}

function readCatalogSearch(params: URLSearchParams, additional: string[]) {
  if (
    params.get("from") !== "job-search" ||
    [...params.keys()].some(
      (key) =>
        params.getAll(key).length !== 1 ||
        (key !== "from" &&
          !additional.includes(key) &&
          !jobSearchFields.some((field) => field === key)),
    )
  )
    return null;
  return jobSearchQuery(params);
}

export function externalTrackerFromCatalog(query: JobQuery) {
  return appendCatalogSearch(externalTrackerHref, query);
}

export function externalTrackerSignIn(
  catalogQuery: JobQuery | null,
  prefill: ExternalTrackInput | null = null,
) {
  return appendDraftHash(appendCatalogSearch(externalTrackerSignInHref, catalogQuery), prefill);
}

export function externalTrackerReturn(params: URLSearchParams, hash = "") {
  const catalogQuery = readCatalogSearch(params, ["returnExternalRole"]);
  return appendDraftHash(
    appendCatalogSearch(externalTrackerHref, catalogQuery),
    params.size === 1 || catalogQuery ? externalRoleDraftFromHash(hash) : null,
  );
}

export function externalTrackerContext(
  search: string,
  hash = "",
): {
  adding: boolean;
  catalogQuery: JobQuery | null;
  prefill: ExternalTrackInput | null;
} {
  if (search.length > 4096) return { adding: false, catalogQuery: null, prefill: null };
  const params = new URLSearchParams(search);
  const request = params.getAll("add");
  const external = request.length === 1 && request[0] === "external";
  const catalogQuery = readCatalogSearch(params, external ? ["add"] : ["application", "followup"]);
  const adding = external && (params.size === 1 || catalogQuery !== null);
  return { adding, catalogQuery, prefill: adding ? externalRoleDraftFromHash(hash) : null };
}
