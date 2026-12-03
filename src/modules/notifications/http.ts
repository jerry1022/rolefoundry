import "server-only";
import { identityContext } from "../identity/server";
import { notificationInput, notificationState } from "./model";
import { errorResponse, privateHeaders, readJsonBody, requireSameOrigin } from "../platform/http";
import { safeDatabaseError } from "../platform/database-errors";
import { ApplicationError } from "../platform/errors";
export async function notificationHttp(request: Request) {
  const id = crypto.randomUUID();
  try {
    const identity = await identityContext();
    requireSameOrigin(request, identity.config.appOrigin);
    await identity.service.currentActor();
    if (new URL(request.url).search || !["GET", "PATCH"].includes(request.method))
      throw new ApplicationError("RF_INVALID_INPUT", 400, "The request is invalid.");
    const { data, error } =
      request.method === "GET"
        ? await identity.client.rpc("notification_read").abortSignal(AbortSignal.timeout(10000))
        : await identity.client
            .rpc("notification_save", { p_data: await readJsonBody(request, notificationInput) })
            .abortSignal(AbortSignal.timeout(10000));
    if (error) throw safeDatabaseError(error);
    return Response.json({ data: notificationState.parse(data) }, { headers: privateHeaders(id) });
  } catch (error) {
    return errorResponse(error, id);
  }
}
