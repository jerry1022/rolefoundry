import { z } from "zod";
import { createBrowserTransport } from "../../platform/browser-http";
import { ApplicationError } from "../../platform/errors";
import { accessRequestPage, type AccessRequestClient } from "../access-requests";
export function createAccessRequestClient(fetcher: typeof fetch = fetch): AccessRequestClient {
  const request = createBrowserTransport(fetcher),
    base = "identity/admin/access-requests";
  return {
    async submit(body, signal) {
      z.object({ received: z.literal(true) }).parse(
        (await request("identity/access-requests", { method: "POST", body, signal })).data,
      );
    },
    async list(cursor, signal) {
      return accessRequestPage.parse(
        await request(base + (cursor ? "?cursor=" + encodeURIComponent(cursor) : ""), { signal }),
      );
    },
    async review(id, body, signal) {
      const result = await request(`${base}/${encodeURIComponent(id)}/review`, {
        method: "POST",
        body,
        signal,
      });
      if (result.data?.ownerId !== body.expectedOwnerId)
        throw new ApplicationError(
          "RF_UNAUTHORIZED",
          401,
          "Your account changed. Refresh the private request queue.",
        );
    },
    async retryMail(id, body, signal) {
      const result = await request(`${base}/${encodeURIComponent(id)}/retry-mail`, {
        method: "POST",
        body,
        signal,
      });
      if (result.data?.ownerId !== body.expectedOwnerId)
        throw new ApplicationError(
          "RF_UNAUTHORIZED",
          401,
          "Your account changed. Refresh the private request queue.",
        );
    },
  };
}
