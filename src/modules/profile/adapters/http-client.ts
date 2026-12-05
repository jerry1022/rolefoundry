import { z } from "zod";
import { evidenceSchema, evidencePageSchema, profileSchema, revisionSchema } from "../model";
import { ApplicationError } from "../../platform/errors";
import type { ProfileClient } from "../ports";

/** Interchangeable browser transport. Session cookies are owned by the server. */
export function createHttpProfileClient(fetcher: typeof fetch = fetch): ProfileClient {
  async function request(path: string, method = "GET", body?: unknown, expectedOwnerId?: string) {
    const response = await fetcher(`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/api/v1/${path}`, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      ...(body === undefined
        ? {}
        : {
            headers: {
              "Content-Type": "application/json",
              ...(expectedOwnerId ? { "X-RoleFoundry-Expected-Owner": expectedOwnerId } : {}),
            },
            body: JSON.stringify(body),
          }),
    });
    const json = await response.json();
    if (!response.ok)
      throw new ApplicationError(
        json.error?.code || "RF_UNAVAILABLE",
        response.status,
        json.error?.message || "The profile service is temporarily unavailable.",
      );
    return json;
  }
  function parseOwned<T>(schema: z.ZodType<T>, value: unknown): T {
    if (!z.object({ ownerId: z.uuid() }).safeParse(value).success)
      throw new ApplicationError(
        "RF_FORBIDDEN",
        403,
        "Your account changed. Refresh the private tracker.",
      );
    return schema.parse(value);
  }
  const mutation = z.object({ evidence: evidenceSchema, revision: revisionSchema });
  return {
    read: async () => parseOwned(profileSchema, (await request("profile")).data),
    update: async (input, expectedOwnerId) =>
      parseOwned(profileSchema, (await request("profile", "PATCH", input, expectedOwnerId)).data),
    list: async (query) => {
      const params = new URLSearchParams({ limit: String(query.limit) });
      if (query.skill) params.set("skill", query.skill);
      if (query.cursor) params.set("cursor", query.cursor);
      return parseOwned(evidencePageSchema, await request(`evidence?${params}`));
    },
    history: async (id) =>
      z.array(evidenceSchema).parse((await request(`evidence/${encodeURIComponent(id)}`)).data),
    create: async (input, expectedOwnerId) =>
      mutation.parse((await request("evidence", "POST", input, expectedOwnerId)).data),
    edit: async (id, input, expectedOwnerId) =>
      mutation.parse(
        (await request(`evidence/${encodeURIComponent(id)}`, "PATCH", input, expectedOwnerId)).data,
      ),
    remove: async (id, input, expectedOwnerId) =>
      z
        .object({ revision: revisionSchema })
        .parse(
          (await request(`evidence/${encodeURIComponent(id)}`, "DELETE", input, expectedOwnerId))
            .data,
        ),
    importDemo: async (input, expectedOwnerId) =>
      parseOwned(
        profileSchema,
        (await request("profile/import", "POST", input, expectedOwnerId)).data,
      ),
  };
}
