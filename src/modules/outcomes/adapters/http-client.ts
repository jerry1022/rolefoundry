import { z } from "zod";
import { createBrowserTransport } from "../../platform/browser-http";
import { packetPageSchema, packetSchema } from "../model";
import type { PacketClient } from "../ports";
import type { OutcomeClient } from "../ports";
import { outcomePageSchema } from "../analytics";
export function createOutcomeClient(fetcher: typeof fetch = fetch): OutcomeClient {
  const request = createBrowserTransport(fetcher);
  return {
    list: async () => outcomePageSchema.parse((await request("outcomes/applications")).data),
    edit: async (id, body) =>
      outcomePageSchema.parse(
        (
          await request(`outcomes/applications/${encodeURIComponent(id)}`, {
            method: "PATCH",
            body,
          })
        ).data,
      ),
  };
}
export function createPacketClient(fetcher: typeof fetch = fetch): PacketClient {
  const request = createBrowserTransport(fetcher);
  return {
    list: async () => packetPageSchema.parse((await request("outcomes/packets")).data),
    create: async (body, idempotencyKey) =>
      packetSchema.parse(
        (await request("outcomes/packets", { method: "POST", body, idempotencyKey })).data,
      ),
    edit: async (id, body) =>
      packetSchema.parse(
        (await request(`outcomes/packets/${encodeURIComponent(id)}`, { method: "PATCH", body }))
          .data,
      ),
    remove: async (id, expectedRevision) =>
      z.object({ deleted: z.literal(true) }).parse(
        (
          await request(`outcomes/packets/${encodeURIComponent(id)}`, {
            method: "DELETE",
            body: { expectedRevision },
          })
        ).data,
      ),
  };
}
