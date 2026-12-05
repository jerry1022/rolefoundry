import type { JobQuery } from "../jobs/model";
import { jobSearchFields, jobSearchHref, jobSearchQuery } from "../jobs/search-link";

export const externalTrackerHref = "/applications/?add=external";
export const externalTrackerSignInHref = "/account/?returnExternalRole=1";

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

export function externalTrackerSignIn(catalogQuery: JobQuery | null) {
  return appendCatalogSearch(externalTrackerSignInHref, catalogQuery);
}

export function externalTrackerReturn(params: URLSearchParams) {
  return appendCatalogSearch(
    externalTrackerHref,
    readCatalogSearch(params, ["returnExternalRole"]),
  );
}

export function externalTrackerContext(search: string): {
  adding: boolean;
  catalogQuery: JobQuery | null;
} {
  if (search.length > 4096) return { adding: false, catalogQuery: null };
  const params = new URLSearchParams(search);
  const request = params.getAll("add");
  const external = request.length === 1 && request[0] === "external";
  const catalogQuery = readCatalogSearch(params, external ? ["add"] : ["application", "followup"]);
  return { adding: external && (params.size === 1 || catalogQuery !== null), catalogQuery };
}
