import "server-only";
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

export async function outcomesHttp(request: Request, action: string[]) {
  const requestId = crypto.randomUUID();
  const send = (data: unknown, status = 200) =>
    Response.json({ data }, { status, headers: privateHeaders(requestId) });
  try {
    if (new URL(request.url).search)
      throw new ApplicationError("RF_INVALID_INPUT", 400, "The query is invalid.");
    const identity = await identityContext();
    requireSameOrigin(request, identity.config.appOrigin);
    await identity.service.currentActor();
    const rpc = async (name: string, args: Record<string, unknown> = {}) => {
      const { data, error } = await identity.client
        .rpc(name, args)
        .abortSignal(AbortSignal.any([request.signal, AbortSignal.timeout(10000)]));
      if (error) throw safeDatabaseError(error);
      return data;
    };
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
