import { z } from "zod";
import { createBrowserTransport } from "../../platform/browser-http";
import { packetPageSchema, packetSchema } from "../model";
import type { PacketClient } from "../ports";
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
