import { z } from "zod";
import { externalTrackerReturn } from "../applications/external-entry";
import { comparisonHref, comparisonIds } from "./comparison";

/** Carry a public role identifier, never a caller-provided redirect URL. */
export function roleSignInHref(roleId: string, destination: "role" | "tracking" = "role") {
  const parsed = z.uuid().safeParse(roleId);
  if (!parsed.success) return "/account/";
  const param = destination === "tracking" ? "returnTrackingRole" : "returnRole";
  return `/account/?${param}=${parsed.data.toLowerCase()}`;
}
export function comparisonSignInHref(ids: string[]) {
  const checked = comparisonIds(ids.join(","));
  return checked ? `/account/?returnComparison=${checked.join(",")}` : "/account/";
}

export function roleReturnTarget(search: string, hash = "") {
  if (search.length > 4096) return null;
  const params = new URLSearchParams(search);
  const role = params.getAll("returnRole"),
    tracking = params.getAll("returnTrackingRole"),
    external = params.getAll("returnExternalRole"),
    comparison = params.getAll("returnComparison");
  if (role.length + tracking.length + external.length + comparison.length !== 1) return null;
  if (comparison.length) {
    const ids = comparisonIds(comparison[0]);
    return ids ? { kind: "comparison" as const, href: comparisonHref(ids) } : null;
  }
  if (external.length)
    return external[0] === "1"
      ? { kind: "external" as const, href: externalTrackerReturn(params, hash) }
      : null;
  const parsed = z.uuid().safeParse(role[0] ?? tracking[0]);
  if (!parsed.success) return null;
  const id = parsed.data.toLowerCase();
  return tracking.length
    ? { kind: "tracking" as const, href: `/applications/?job=${id}` }
    : { kind: "role" as const, href: `/roles/${id}/` };
}
