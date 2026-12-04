import { linkPolicySchema } from "./model";
/** Deployment-owned admission only; malformed input never appears in errors or logs. */
export function readCourseLinkPolicies(raw = "[]") {
  try {
    if (Buffer.byteLength(raw) > 32768) throw Error();
    const policies = linkPolicySchema
      .array()
      .max(20)
      .parse(JSON.parse(raw || "[]"));
    if (new Set(policies.map((p) => p.sourceId)).size !== policies.length) throw Error();
    return policies;
  } catch {
    throw Error("Course link policy is invalid; no configuration is printed.");
  }
}
