import "server-only";
import { z } from "zod";
import { identityContext } from "../identity/server";
import { privateHeaders, errorResponse } from "../platform/http";
import { safeDatabaseError } from "../platform/database-errors";
import { ApplicationError } from "../platform/errors";
const schema = z.object({
  checkedAt: z.string(),
  enabled: z.boolean(),
  lastAutomaticSuccess: z.string().nullable(),
  data: z.array(
    z.object({
      id: z.uuid(),
      source: z.enum(["operator", "cron"]),
      cronRunId: z.number().nullable(),
      requestId: z.number().nullable(),
      state: z.enum(["queued", "running", "completed", "failed", "expired"]),
      requestedAt: z.string(),
      startedAt: z.string().nullable(),
      finishedAt: z.string().nullable(),
      batches: z.number().nullable(),
      safeError: z.enum(["RF_UNAVAILABLE", "RF_CANCELED", "RF_TIMED_OUT"]).nullable(),
    }),
  ),
});
export async function automationHttp(request: Request) {
  const id = crypto.randomUUID();
  try {
    const identity = await identityContext(),
      actor = await identity.service.currentActor();
    await identity.service.authorize(actor, "operations:read");
    if (new URL(request.url).search)
      throw new ApplicationError("RF_INVALID_INPUT", 400, "The diagnostics query is invalid.");
    const { data, error } = await identity.client
      .rpc("hosted_worker_status")
      .abortSignal(AbortSignal.timeout(10000));
    if (error) throw safeDatabaseError(error);
    return Response.json({ data: schema.parse(data) }, { headers: privateHeaders(id) });
  } catch (error) {
    return errorResponse(error, id);
  }
}
