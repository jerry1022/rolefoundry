import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { GatewayRuntime } from "../../gateway/adapters/runtime";
import { databaseError } from "../../identity/core";
import { ApplicationError } from "../../platform/errors";
import { sessionSchema } from "../model";
import { coachingInput, coachingRequest, coachingSpecFor } from "../coaching";

export async function coachInterview(
  client: SupabaseClient,
  runtime: GatewayRuntime,
  id: string,
  owner: string,
  input: z.infer<typeof coachingInput>,
  signal: AbortSignal,
) {
  if (!runtime.enabled("interview.coach"))
    throw new ApplicationError(
      "RF_NOT_CONFIGURED",
      503,
      "This service is not configured for this deployment.",
    );
  const claim = await client.rpc("interview_coach_claim", {
    p_id: id,
    p_owner: owner,
    p_revision: input.expectedRevision,
    p_kind: input.kind,
    p_question: input.question,
  });
  if (claim.error) throw databaseError(claim.error);
  const { session, taskId, token } = z
    .object({ session: sessionSchema, taskId: z.uuid(), token: z.uuid() })
    .parse(claim.data);
  let settled = false;
  const settle = (output: unknown) =>
    client.rpc("interview_coach_settle", {
      p_id: id,
      p_owner: owner,
      p_revision: input.expectedRevision,
      p_token: token,
      p_kind: input.kind,
      p_output: output,
    });
  try {
    const request = coachingRequest(session, input, owner, taskId);
    const result = await runtime.gateway!.execute(request, coachingSpecFor(request), signal);
    await runtime.recorder.record(result, AbortSignal.timeout(5000));
    const publication = await settle(result.output);
    if (publication.error) throw databaseError(publication.error);
    settled = publication.data === true;
    if (!settled)
      throw new ApplicationError("RF_UNAVAILABLE", 503, "The service is temporarily unavailable.");
  } finally {
    if (!settled) {
      try {
        await settle(null);
      } catch {}
    }
  }
}
