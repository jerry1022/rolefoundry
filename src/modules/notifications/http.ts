import "server-only";
import { identityContext } from "../identity/server";
import { notificationUpdateInput, notificationState, notificationView } from "./model";
import { errorResponse, privateHeaders, readJsonBody, requireSameOrigin } from "../platform/http";
import { safeDatabaseError } from "../platform/database-errors";
import { ApplicationError } from "../platform/errors";
export async function notificationHttp(request: Request) {
  const id = crypto.randomUUID();
  try {
    const identity = await identityContext();
    requireSameOrigin(request, identity.config.appOrigin);
    const actor = await identity.service.currentActor();
    if (new URL(request.url).search || !["GET", "PATCH"].includes(request.method))
      throw new ApplicationError("RF_INVALID_INPUT", 400, "The request is invalid.");
    let input;
    if (request.method === "PATCH") {
      const { expectedOwnerId, ...preferences } = await readJsonBody(
        request,
        notificationUpdateInput,
      );
      if (expectedOwnerId !== actor.userId)
        throw new ApplicationError(
          "RF_UNAUTHORIZED",
          401,
          "Your account changed or signed out. Sign in and refresh your private activity.",
        );
      input = preferences;
    }
    const { data, error } =
      request.method === "GET"
        ? await identity.client.rpc("notification_read_v2").abortSignal(AbortSignal.timeout(10000))
        : await identity.client
            .rpc("notification_save_v2", { p_data: input })
            .abortSignal(AbortSignal.timeout(10000));
    if (error) throw safeDatabaseError(error);
    return Response.json(
      { data: notificationView.parse({ ...notificationState.parse(data), ownerId: actor.userId }) },
      { headers: privateHeaders(id) },
    );
  } catch (error) {
    return errorResponse(error, id);
  }
}
