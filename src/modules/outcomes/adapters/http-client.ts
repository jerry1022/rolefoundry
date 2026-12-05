import { z } from "zod";
import { radarStateSchema, type RadarClient } from "../radar";
import { createBrowserTransport } from "../../platform/browser-http";
import { packetPageSchema, packetSchema } from "../model";
import type { PacketClient } from "../ports";
import type { OutcomeClient } from "../ports";
import { outcomePageSchema } from "../analytics";
import type { ProjectClient } from "../ports";
import { projectPageSchema, portfolioProjectSchema } from "../projects";
import {
  evidenceShareSchema,
  sharePageSchema,
  shareResultSchema,
  publicShareSchema,
} from "../sharing";
import type { ShareClient, PublicShareClient } from "../ports";
import { ApplicationError } from "../../platform/errors";
import type { FeedbackClient } from "../ports";
import { feedbackPageSchema, interviewFeedbackRecord, feedbackPracticeResult } from "../feedback";
export function createRadarClient(fetcher: typeof fetch = fetch): RadarClient {
  const request = createBrowserTransport(fetcher);
  return {
    read: async () => radarStateSchema.parse((await request("outcomes/radar/")).data),
    change: async (body, expectedOwnerId) =>
      radarStateSchema.parse(
        (
          await request("outcomes/radar/", {
            method: "PATCH",
            body: { ...body, ...(expectedOwnerId ? { expectedOwnerId } : {}) },
          })
        ).data,
      ),
  };
}
export function createFeedbackClient(fetcher: typeof fetch = fetch): FeedbackClient {
  const request = createBrowserTransport(fetcher);
  return {
    list: async () => feedbackPageSchema.parse((await request("outcomes/feedback")).data),
    create: async (body, idempotencyKey, expectedOwnerId) =>
      interviewFeedbackRecord.parse(
        (
          await request("outcomes/feedback", {
            method: "POST",
            body: { ...body, ...(expectedOwnerId ? { expectedOwnerId } : {}) },
            idempotencyKey,
          })
        ).data,
      ),
    edit: async (id, body) =>
      interviewFeedbackRecord.parse(
        (await request(`outcomes/feedback/${encodeURIComponent(id)}`, { method: "PATCH", body }))
          .data,
      ),
    practice: async (id, body, idempotencyKey) =>
      feedbackPracticeResult.parse(
        (
          await request(`outcomes/feedback/${encodeURIComponent(id)}/practice`, {
            method: "POST",
            body,
            idempotencyKey,
          })
        ).data,
      ),
    remove: async (id, expectedRevision) =>
      z.object({ deleted: z.literal(true) }).parse(
        (
          await request(`outcomes/feedback/${encodeURIComponent(id)}`, {
            method: "DELETE",
            body: { expectedRevision },
          })
        ).data,
      ),
  };
}
export function createShareClient(fetcher: typeof fetch = fetch): ShareClient {
  const request = createBrowserTransport(fetcher);
  return {
    list: async () => sharePageSchema.parse((await request("outcomes/shares")).data),
    create: async (body, idempotencyKey) =>
      shareResultSchema.parse(
        (await request("outcomes/shares", { method: "POST", body, idempotencyKey })).data,
      ),
    rotate: async (id, expectedRevision) =>
      shareResultSchema.parse(
        (
          await request(`outcomes/shares/${encodeURIComponent(id)}/rotate`, {
            method: "POST",
            body: { expectedRevision, publishConsent: true },
          })
        ).data,
      ),
    revoke: async (id, expectedRevision) =>
      evidenceShareSchema.parse(
        (
          await request(`outcomes/shares/${encodeURIComponent(id)}/revoke`, {
            method: "POST",
            body: { expectedRevision },
          })
        ).data,
      ),
    remove: async (id, expectedRevision) =>
      z.object({ deleted: z.literal(true) }).parse(
        (
          await request(`outcomes/shares/${encodeURIComponent(id)}`, {
            method: "DELETE",
            body: { expectedRevision },
          })
        ).data,
      ),
  };
}
export function createPublicShareClient(fetcher: typeof fetch = fetch): PublicShareClient {
  return {
    read: async (token) => {
      const r = await fetcher(
        `${process.env.NEXT_PUBLIC_BASE_PATH || ""}/api/v1/outcomes/public-evidence/`,
        {
          method: "POST",
          credentials: "omit",
          cache: "no-store",
          referrerPolicy: "no-referrer",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
          signal: AbortSignal.timeout(15000),
        },
      );
      const value = await r.json();
      if (!r.ok)
        throw new ApplicationError(
          value.error?.code ?? "RF_UNAVAILABLE",
          r.status,
          value.error?.message ?? "The service is temporarily unavailable.",
        );
      return publicShareSchema.parse(value.data);
    },
  };
}
export function createProjectClient(fetcher: typeof fetch = fetch): ProjectClient {
  const request = createBrowserTransport(fetcher);
  return {
    list: async () => projectPageSchema.parse((await request("outcomes/projects")).data),
    create: async (body, idempotencyKey) =>
      portfolioProjectSchema.parse(
        (await request("outcomes/projects", { method: "POST", body, idempotencyKey })).data,
      ),
    edit: async (id, body) =>
      portfolioProjectSchema.parse(
        (await request(`outcomes/projects/${encodeURIComponent(id)}`, { method: "PATCH", body }))
          .data,
      ),
    remove: async (id, expectedRevision) =>
      z.object({ deleted: z.literal(true) }).parse(
        (
          await request(`outcomes/projects/${encodeURIComponent(id)}`, {
            method: "DELETE",
            body: { expectedRevision },
          })
        ).data,
      ),
  };
}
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
