import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { identityContext } from "../identity/server";
import { safeDatabaseError } from "../platform/database-errors";
import { ApplicationError } from "../platform/errors";
import { errorResponse, privateHeaders, readJsonBody, requireSameOrigin } from "../platform/http";
import { packetInputSchema, packetEditSchema, packetSchema, packetPageSchema } from "./model";
import { outcomePageSchema, attributionSchema } from "./analytics";
import {
  projectCreateSchema,
  projectEditSchema,
  projectPageSchema,
  portfolioProjectSchema,
} from "./projects";
import { shareInputSchema, evidenceShareSchema, sharePageSchema } from "./sharing";
import { publicEvidenceHttp } from "./public-http";
import { radarStateSchema, radarChangeSchema } from "./radar";
import { dailySnapshotSchema } from "./daily";
import { sessionSchema } from "../interview/model";
import {
  feedbackPageSchema,
  interviewFeedbackInput,
  interviewFeedbackEdit,
  interviewFeedbackRecord,
  feedbackPracticeInput,
} from "./feedback";

export async function outcomesHttp(request: Request, action: string[]) {
  const requestId = crypto.randomUUID();
  const send = (data: unknown, status = 200) =>
    Response.json({ data }, { status, headers: privateHeaders(requestId) });
  try {
    if (new URL(request.url).search)
      throw new ApplicationError("RF_INVALID_INPUT", 400, "The query is invalid.");
    if (action.join("/") === "public-evidence" && request.method === "POST")
      return publicEvidenceHttp(request);
    const identity = await identityContext();
    requireSameOrigin(request, identity.config.appOrigin);
    const actor = await identity.service.currentActor();
    const rpc = async (name: string, args: Record<string, unknown> = {}) => {
      const { data, error } = await identity.client
        .rpc(name, args)
        .abortSignal(AbortSignal.any([request.signal, AbortSignal.timeout(10000)]));
      if (error) throw safeDatabaseError(error);
      return data;
    };
    if (action.join("/") === "daily" && request.method === "GET")
      return send(dailySnapshotSchema.parse(await rpc("career_daily_snapshot")));
    if (action.join("/") === "radar") {
      if (request.method === "GET")
        return send(radarStateSchema.parse(await rpc("job_radar_read")));
      if (request.method === "PATCH") {
        const ownerField = { expectedOwnerId: z.uuid().optional() };
        const { expectedOwnerId, ...input } = await readJsonBody(
          request,
          z.discriminatedUnion("operation", [
            radarChangeSchema.options[0].extend(ownerField),
            radarChangeSchema.options[1].extend(ownerField),
            radarChangeSchema.options[2].extend(ownerField),
          ]),
          8192,
        );
        if (expectedOwnerId !== undefined && expectedOwnerId !== actor.userId)
          throw new ApplicationError(
            "RF_UNAUTHORIZED",
            401,
            "Your account changed. Refresh the private tracker.",
          );
        return send(radarStateSchema.parse(await rpc("job_radar_change", { p_data: input })));
      }
    }
    if (action.join("/") === "feedback") {
      if (request.method === "GET")
        return send(feedbackPageSchema.parse(await rpc("interview_feedback_list")));
      if (request.method === "POST") {
        const { expectedOwnerId, ...input } = await readJsonBody(
          request,
          interviewFeedbackInput.extend({ expectedOwnerId: z.uuid().optional() }).strict(),
          100000,
        );
        if (expectedOwnerId !== undefined && expectedOwnerId !== actor.userId)
          throw new ApplicationError(
            "RF_UNAUTHORIZED",
            401,
            "Your account changed. Refresh the private tracker.",
          );
        const key = z
          .string()
          .regex(/^[a-zA-Z0-9_-]{8,120}$/)
          .safeParse(request.headers.get("idempotency-key"));
        if (!key.success)
          throw new ApplicationError("RF_INVALID_INPUT", 400, "The request is invalid.");
        return send(
          interviewFeedbackRecord.parse(
            await rpc("interview_feedback_create", {
              p_input: input,
              p_key: key.data,
            }),
          ),
          201,
        );
      }
    }
    if (action.length >= 2 && action.length <= 3 && action[0] === "feedback") {
      const id = z.uuid().safeParse(action[1]);
      if (!id.success)
        throw new ApplicationError("RF_INVALID_INPUT", 400, "The request is invalid.");
      if (action.length === 2 && request.method === "PATCH")
        return send(
          interviewFeedbackRecord.parse(
            await rpc("interview_feedback_edit", {
              p_id: id.data,
              p_data: await readJsonBody(request, interviewFeedbackEdit, 60000),
            }),
          ),
        );
      if (action.length === 2 && request.method === "DELETE") {
        const input = await readJsonBody(
          request,
          z.object({ expectedRevision: z.number().int().positive() }).strict(),
        );
        return send(
          await rpc("interview_feedback_delete", {
            p_id: id.data,
            p_expected: input.expectedRevision,
          }),
        );
      }
      if (action.length === 3 && action[2] === "practice" && request.method === "POST") {
        const key = z
          .string()
          .regex(/^[a-zA-Z0-9_-]{8,120}$/)
          .safeParse(request.headers.get("idempotency-key"));
        if (!key.success)
          throw new ApplicationError("RF_INVALID_INPUT", 400, "The request is invalid.");
        const result = await rpc("interview_feedback_practice", {
          p_id: id.data,
          p_input: await readJsonBody(request, feedbackPracticeInput, 8192),
          p_key: key.data,
        });
        return send(
          {
            record: interviewFeedbackRecord.parse(result.record),
            sessionId: sessionSchema.parse(result.session).id,
          },
          201,
        );
      }
    }
    if (action.join("/") === "shares") {
      if (request.method === "GET")
        return send(sharePageSchema.parse(await rpc("evidence_share_list")));
      if (request.method === "POST") {
        const key = z
          .string()
          .regex(/^[a-zA-Z0-9_-]{8,120}$/)
          .safeParse(request.headers.get("idempotency-key"));
        if (!key.success)
          throw new ApplicationError("RF_INVALID_INPUT", 400, "The request is invalid.");
        const token = randomBytes(32).toString("base64url"),
          hash = createHash("sha256").update(token).digest("hex");
        const result = await rpc("evidence_share_create", {
          p_input: await readJsonBody(request, shareInputSchema, 8192),
          p_hash: hash,
          p_key: key.data,
        });
        return send(
          {
            share: evidenceShareSchema.parse(result.share),
            token: result.created === true ? token : null,
          },
          201,
        );
      }
    }
    if (action.length >= 2 && action.length <= 3 && action[0] === "shares") {
      const id = z.uuid().safeParse(action[1]);
      if (!id.success)
        throw new ApplicationError("RF_INVALID_INPUT", 400, "The request is invalid.");
      if (action.length === 3 && action[2] === "rotate" && request.method === "POST") {
        const input = await readJsonBody(
          request,
          z
            .object({
              expectedRevision: z.number().int().positive(),
              publishConsent: z.literal(true),
            })
            .strict(),
        );
        const token = randomBytes(32).toString("base64url"),
          hash = createHash("sha256").update(token).digest("hex");
        const share = evidenceShareSchema.parse(
          await rpc("evidence_share_change", {
            p_id: id.data,
            p_expected: input.expectedRevision,
            p_operation: "rotate",
            p_hash: hash,
            p_consent: true,
          }),
        );
        return send({ share, token });
      }
      if (
        (action.length === 3 && action[2] === "revoke" && request.method === "POST") ||
        (action.length === 2 && request.method === "DELETE")
      ) {
        const input = await readJsonBody(
          request,
          z.object({ expectedRevision: z.number().int().positive() }).strict(),
        );
        const result = await rpc("evidence_share_change", {
          p_id: id.data,
          p_expected: input.expectedRevision,
          p_operation: request.method === "DELETE" ? "delete" : "revoke",
        });
        return send(request.method === "DELETE" ? result : evidenceShareSchema.parse(result));
      }
    }
    if (action.join("/") === "projects") {
      if (request.method === "GET")
        return send(projectPageSchema.parse(await rpc("portfolio_project_list")));
      if (request.method === "POST") {
        const key = z
          .string()
          .regex(/^[a-zA-Z0-9_-]{8,120}$/)
          .safeParse(request.headers.get("idempotency-key"));
        if (!key.success)
          throw new ApplicationError("RF_INVALID_INPUT", 400, "The request is invalid.");
        return send(
          portfolioProjectSchema.parse(
            await rpc("portfolio_project_create", {
              p_input: await readJsonBody(request, projectCreateSchema, 8192),
              p_key: key.data,
            }),
          ),
          201,
        );
      }
    }
    if (action.length === 2 && action[0] === "projects") {
      const id = z.uuid().safeParse(action[1]);
      if (!id.success)
        throw new ApplicationError("RF_INVALID_INPUT", 400, "The request is invalid.");
      if (request.method === "PATCH")
        return send(
          portfolioProjectSchema.parse(
            await rpc("portfolio_project_edit", {
              p_id: id.data,
              p_data: await readJsonBody(request, projectEditSchema, 20000),
            }),
          ),
        );
      if (request.method === "DELETE") {
        const input = await readJsonBody(
          request,
          z.object({ expectedRevision: z.number().int().positive() }).strict(),
        );
        return send(
          await rpc("portfolio_project_delete", {
            p_id: id.data,
            p_expected: input.expectedRevision,
          }),
        );
      }
    }
    if (action.join("/") === "applications" && request.method === "GET")
      return send(outcomePageSchema.parse(await rpc("application_outcomes")));
    if (action.length === 2 && action[0] === "applications" && request.method === "PATCH") {
      const id = z.uuid().safeParse(action[1]);
      if (!id.success)
        throw new ApplicationError("RF_INVALID_INPUT", 400, "The request is invalid.");
      const input = await readJsonBody(request, attributionSchema, 4096);
      return send(
        outcomePageSchema.parse(
          await rpc("application_outcome_edit", { p_id: id.data, p_data: input }),
        ),
      );
    }
    if (action.join("/") === "packets") {
      if (request.method === "GET")
        return send(packetPageSchema.parse(await rpc("application_packet_list")));
      if (request.method === "POST") {
        const key = z
          .string()
          .regex(/^[a-zA-Z0-9_-]{8,120}$/)
          .safeParse(request.headers.get("idempotency-key"));
        if (!key.success)
          throw new ApplicationError("RF_INVALID_INPUT", 400, "The request is invalid.");
        const input = await readJsonBody(request, packetInputSchema, 100000);
        return send(
          packetSchema.parse(
            await rpc("application_packet_create", { p_input: input, p_key: key.data }),
          ),
          201,
        );
      }
    }
    if (action.length === 2 && action[0] === "packets") {
      const id = z.uuid().safeParse(action[1]);
      if (!id.success)
        throw new ApplicationError("RF_INVALID_INPUT", 400, "The request is invalid.");
      if (request.method === "PATCH") {
        const edit = await readJsonBody(request, packetEditSchema, 60000);
        return send(
          packetSchema.parse(await rpc("application_packet_edit", { p_id: id.data, p_data: edit })),
        );
      }
      if (request.method === "DELETE") {
        const input = await readJsonBody(
          request,
          z.object({ expectedRevision: z.number().int().positive() }).strict(),
        );
        return send(
          await rpc("application_packet_delete", {
            p_id: id.data,
            p_expected: input.expectedRevision,
          }),
        );
      }
    }
    throw new ApplicationError("RF_NOT_FOUND", 404, "The resource is unavailable.");
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
