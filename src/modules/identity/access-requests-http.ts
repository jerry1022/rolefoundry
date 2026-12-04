import "server-only";
import { z } from "zod";
import { identityContext } from "./server";
import { IdentityError, databaseError } from "./core";
import {
  accessRequestInput,
  accessRequestPage,
  accessReviewInput,
  accessMailRetryInput,
} from "./access-requests";
import { accessRequestBucket } from "./access-requests-ip";
import { privateHeaders, errorResponse, requireSameOrigin, readJsonBody } from "../platform/http";
const cursorSchema = z
  .object({ createdAt: z.iso.datetime({ offset: true }), id: z.uuid() })
  .strict();
function decodeCursor(cursor: string | null) {
  if (cursor === null) return null;
  try {
    if (cursor.length > 512) throw Error();
    return cursorSchema.parse(JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")));
  } catch {
    throw new IdentityError("RF_INVALID_INPUT");
  }
}
export async function accessRequestsHttp(request: Request, action: string[]) {
  const requestId = crypto.randomUUID(),
    headers = privateHeaders(requestId);
  try {
    const ctx = await identityContext();
    requireSameOrigin(request, ctx.config.appOrigin);
    const query = new URL(request.url).searchParams;
    if (action.length === 1 && action[0] === "access-requests" && request.method === "POST") {
      if (query.size) throw new IdentityError("RF_INVALID_INPUT");
      const input = await readJsonBody(request, accessRequestInput, 1024);
      const { error } = await ctx
        .privileged()
        .rpc("identity_access_request_submit", {
          p_email: input.email,
          p_locale: input.locale,
          p_policy: input.policyVersion,
          p_bucket: accessRequestBucket(
            request,
            ctx.config.serviceKey,
            ctx.config.appOrigin,
            process.env.VERCEL === "1",
          ),
        })
        .abortSignal(AbortSignal.timeout(10000));
      if (error) throw databaseError(error);
      return Response.json({ data: { received: true } }, { status: 202, headers });
    }
    if (action[0] !== "admin" || action[1] !== "access-requests")
      throw new IdentityError("RF_NOT_FOUND");
    const actor = await ctx.service.currentActor();
    await ctx.service.authorize(actor, "admin:invitations");
    const rpc = async (name: string, args: Record<string, unknown>) => {
      const { data, error } = await ctx.client
        .rpc(name, args)
        .abortSignal(AbortSignal.timeout(10000));
      if (error) throw databaseError(error);
      return data;
    };
    if (request.method === "GET" && action.length === 2) {
      if ([...query.keys()].some((key) => key !== "cursor" || query.getAll(key).length !== 1))
        throw new IdentityError("RF_INVALID_INPUT");
      const cursor = decodeCursor(query.get("cursor")),
        raw = await rpc("identity_access_request_rows", {
          p_before: cursor?.createdAt ?? null,
          p_id: cursor?.id ?? null,
        });
      const page = accessRequestPage.parse({
        ...raw,
        nextCursor:
          raw.next === null
            ? null
            : Buffer.from(JSON.stringify(cursorSchema.parse(raw.next))).toString("base64url"),
      });
      if (page.ownerId !== actor.userId) throw new IdentityError("RF_UNAUTHORIZED");
      return Response.json(page, { headers });
    }
    if (query.size) throw new IdentityError("RF_INVALID_INPUT");
    if (request.method === "POST" && action.length === 4 && z.uuid().safeParse(action[2]).success) {
      if (action[3] === "review") {
        const input = await readJsonBody(request, accessReviewInput, 256);
        if (input.expectedOwnerId !== actor.userId) throw new IdentityError("RF_UNAUTHORIZED");
        await rpc("identity_access_request_review", {
          p_id: action[2],
          p_expected: input.expectedRevision,
          p_decision: input.decision,
        });
        return Response.json({ data: { reviewed: true, ownerId: actor.userId } }, { headers });
      }
      if (action[3] === "retry-mail") {
        const input = await readJsonBody(request, accessMailRetryInput, 128);
        if (input.expectedOwnerId !== actor.userId) throw new IdentityError("RF_UNAUTHORIZED");
        await rpc("identity_access_request_mail_retry", {
          p_id: action[2],
          p_expected: input.expectedRevision,
        });
        return Response.json({ data: { queued: true, ownerId: actor.userId } }, { headers });
      }
    }
    throw new IdentityError("RF_NOT_FOUND");
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
