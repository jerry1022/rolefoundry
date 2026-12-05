import { querySchema, type JobQuery } from "./model";
export const jobSearchFields = [
  "q",
  "track",
  "specialization",
  "workplace",
  "location",
  "level",
  "sort",
  "freshness",
] as const;
type Parameters = URLSearchParams | Record<string, string | string[] | undefined>;
/** Only public catalog filters enter a search recipe; private state and pagination never do. */
export function jobSearchQuery(params: Parameters): JobQuery | null {
  const input: Record<string, string> = {};
  for (const field of jobSearchFields) {
    const value =
      params instanceof URLSearchParams
        ? params.getAll(field).length > 1
          ? params.getAll(field)
          : (params.get(field) ?? undefined)
        : params[field];
    if (Array.isArray(value)) return null;
    if (value !== undefined && value !== "") input[field] = value;
  }
  const result = querySchema.safeParse(input);
  return result.success ? result.data : null;
}
export function jobSearchHref(input: JobQuery) {
  const query = querySchema.parse(input),
    params = new URLSearchParams();
  for (const field of jobSearchFields) if (query[field]) params.set(field, query[field]);
  return "/jobs/" + (params.size ? "?" + params.toString() : "");
}
