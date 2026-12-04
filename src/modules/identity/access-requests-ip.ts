import "server-only";
import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { IdentityError } from "./core";

/** Vercel overwrites these headers. Other public hosts use a conservative shared bucket. */
export function accessRequestBucket(
  request: Request,
  serviceKey: string,
  origin: string,
  vercel: boolean,
) {
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(new URL(origin).hostname);
  const forwarded = vercel
    ? (request.headers.get("x-vercel-forwarded-for") ?? request.headers.get("x-forwarded-for"))
    : local
      ? request.headers.get("x-forwarded-for")
      : null;
  const candidate = forwarded?.trim();
  if (vercel && (!candidate || !isIP(candidate))) throw new IdentityError("RF_UNAVAILABLE");
  const address = candidate && isIP(candidate) ? candidate : local ? "local" : "untrusted-network";
  return createHmac("sha256", serviceKey).update(`access-requests:v1:${address}`).digest("hex");
}
