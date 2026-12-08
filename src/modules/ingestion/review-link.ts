import { z } from "zod";

export function importReviewHref(id: string) {
  return `/admin/?${new URLSearchParams({ review: id })}#publication-review`;
}

export function importReviewFromSearch(search: URLSearchParams) {
  return uniqueId(search, "review");
}

export const pendingOpeningsSectionId = "pending-new-openings";

export function pendingSourceOpeningsHref(sourceId: string) {
  return `/admin/?${new URLSearchParams({ openingSource: sourceId })}#${pendingOpeningsSectionId}`;
}

export function pendingSourceFromSearch(search: URLSearchParams) {
  return search.has("review") ? null : uniqueId(search, "openingSource");
}

function uniqueId(search: URLSearchParams, key: string) {
  const values = search.getAll(key);
  if (values.length !== 1) return null;
  const id = z.uuid().safeParse(values[0]);
  return id.success ? id.data.toLowerCase() : null;
}
