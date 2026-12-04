import "server-only";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { runWorker } from "../../../apps/worker/src/runtime";
import { documentRuntimeReady } from "../../../apps/worker/src/readiness";
import { privateHeaders } from "../platform/http";
/** No browser session can mint a trigger. A database-issued capability is consumed once. */
export async function hostedWorkerHttp(request: Request) {
  const headers = privateHeaders(crypto.randomUUID());
  const respond = (status: number, code: string, courseChecks?: number) =>
    Response.json(
      { code, ...(courseChecks === undefined ? {} : { courseChecks }) },
      { status, headers },
    );
  if (process.env.ROLEFOUNDRY_SCHEDULED_WORKER_ENABLED !== "true")
    return respond(503, "RF_UNAVAILABLE");
  const token = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return respond(401, "RF_UNAUTHORIZED");
  if (
    new URL(request.url).search ||
    request.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return respond(400, "RF_INVALID_INPUT");
  // Read a bounded stream before consuming the capability, never an unbounded request.json().
  try {
    const reader = request.body?.getReader();
    if (!reader) return respond(400, "RF_INVALID_INPUT");
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 1024) {
        await reader.cancel();
        return respond(400, "RF_INVALID_INPUT");
      }
      chunks.push(value);
    }
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length)
      return respond(400, "RF_INVALID_INPUT");
  } catch {
    return respond(400, "RF_INVALID_INPUT");
  }
  const url = process.env.SUPABASE_URL,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return respond(503, "RF_UNAVAILABLE");
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          signal: AbortSignal.any([
            ...(init?.signal ? [init.signal] : []),
            AbortSignal.timeout(10000),
          ]),
        }),
    },
  });
  let admission: { id: string; leaseToken: string } | undefined,
    failed = true,
    batches = 0,
    courseChecks = 0;
  try {
    const claim = await client.rpc("hosted_worker_claim", {
      p_hash: createHash("sha256").update(token).digest("hex"),
    });
    if (claim.error) return respond(503, "RF_UNAVAILABLE");
    if (!claim.data) return respond(401, "RF_UNAUTHORIZED");
    if (claim.data.busy) return respond(409, "RF_BUSY");
    admission = claim.data;
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(230000)]);
    await documentRuntimeReady(process.cwd(), signal);
    const result = await runWorker({
      drain: true,
      workerId: admission!.id,
      documentRoot: process.cwd(),
      signal,
      runMilliseconds: 225000,
    });
    failed = result.failed || signal.aborted;
    batches = result.batches;
    courseChecks = result.courseChecks;
  } catch {
    failed = true;
  }
  if (!admission) return respond(503, "RF_UNAVAILABLE");
  try {
    const result = await client.rpc("hosted_worker_finish", {
      p_id: admission.id,
      p_lease: admission.leaseToken,
      p_failed: failed,
      p_batches: batches,
    });
    if (result.error || result.data !== true) return respond(503, "RF_UNAVAILABLE");
  } catch {
    return respond(503, "RF_UNAVAILABLE");
  }
  return respond(failed ? 503 : 200, failed ? "RF_UNAVAILABLE" : "RF_COMPLETED", courseChecks);
}
