import { z } from "zod";
import { pendingOpeningsQuery, type PendingOpeningsQuery } from "./model";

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

const queueFilters = {
  source: "openingSource",
  location: "openingLocation",
  clearOnly: "openingClear",
  skill: "openingSkill",
  order: "openingOrder",
} as const;

export function pendingQueueHref(query: PendingOpeningsQuery) {
  const params = new URLSearchParams();
  for (const field of Object.keys(queueFilters) as (keyof typeof queueFilters)[]) {
    const value = field === "order" ? (query.order ?? "newest") : query[field];
    if (value) params.set(queueFilters[field], value);
  }
  return `/admin/?${params}#${pendingOpeningsSectionId}`;
}

export function pendingQueueFromSearch(
  search: URLSearchParams,
): PendingOpeningsQuery | null | undefined {
  const fields = Object.entries(queueFilters);
  if (search.has("review") || !fields.some(([, key]) => search.has(key))) return;
  if (fields.some(([, key]) => search.getAll(key).length > 1)) return null;
  const result = pendingOpeningsQuery.safeParse(
    Object.fromEntries(
      fields.map(([field, key]) => {
        const value = search.get(key);
        if (field === "source") return [field, value?.toLowerCase()];
        // Existing links from the crawler include only a source and start with unflagged results.
        if (field === "order") return [field, value ?? "ready"];
        return [field, value ?? undefined];
      }),
    ),
  );
  return result.success ? result.data : null;
}

function uniqueId(search: URLSearchParams, key: string) {
  const values = search.getAll(key);
  if (values.length !== 1) return null;
  const id = z.uuid().safeParse(values[0]);
  return id.success ? id.data.toLowerCase() : null;
}
