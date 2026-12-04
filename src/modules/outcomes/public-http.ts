import "server-only";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { identityConfig } from "../identity/server";
import { ApplicationError } from "../platform/errors";
import { errorResponse, readJsonBody } from "../platform/http";
import { publicTokenSchema, publicShareSchema } from "./sharing";
export async function publicEvidenceHttp(request: Request) {
  const requestId = crypto.randomUUID();
  const headers = {
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, noarchive",
    "X-Content-Type-Options": "nosniff",
    "X-Request-Id": requestId,
  };
  try {
    const body = await readJsonBody(
      request,
      z.object({ token: publicTokenSchema }).strict(),
      1024,
    ).catch(() => {
      throw new ApplicationError("RF_NOT_FOUND", 404, "The resource is unavailable.");
    });
    const config = identityConfig();
    // This client deliberately has no cookie session and no privileged key.
    const client = createClient(config.url, config.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await client
      .rpc("evidence_share_public", {
        p_hash: createHash("sha256").update(body.token).digest("hex"),
      })
      .abortSignal(AbortSignal.any([request.signal, AbortSignal.timeout(10000)]));
    if (error) {
      if (error.message === "RF_NOT_FOUND")
        throw new ApplicationError("RF_NOT_FOUND", 404, "The resource is unavailable.");
      throw new ApplicationError("RF_UNAVAILABLE", 503, "The service is temporarily unavailable.");
    }
    return Response.json({ data: publicShareSchema.parse(data) }, { headers });
  } catch (error) {
    const response = errorResponse(error, requestId);
    for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
    return response;
  }
}
