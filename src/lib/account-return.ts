import { roleReturnTarget } from "../modules/jobs/role-signin";
import { workSamplePortfolioHref } from "../modules/outcomes/work-sample-portfolio";

export function accountReturnTarget(search: string, hash = "") {
  if (search.length > 4096) return null;
  const params = new URLSearchParams(search);
  if (params.has("returnWorkSample")) {
    return params.size === 1 && params.get("returnWorkSample") === "1" && !hash
      ? { kind: "work-sample" as const, href: workSamplePortfolioHref }
      : null;
  }
  return roleReturnTarget(search, hash);
}
