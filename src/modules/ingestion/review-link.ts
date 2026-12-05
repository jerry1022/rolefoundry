import { z } from "zod";

export function importReviewHref(id: string) {
  return `/admin/?${new URLSearchParams({ review: id })}#publication-review`;
}

export function importReviewFromSearch(search: URLSearchParams) {
  const values = search.getAll("review");
  if (values.length !== 1) return null;
  const id = z.uuid().safeParse(values[0]);
  return id.success ? id.data.toLowerCase() : null;
}
