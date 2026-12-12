import "server-only";
import { openingAvailability } from "./adapters/opening-availability";
import { z } from "zod";
import { publicCatalogContext, privateCatalogContext } from "./server";
import { privateHeaders, errorResponse, readJsonBody, requireSameOrigin } from "../platform/http";
import { ApplicationError } from "../platform/errors";
import { sourceReportSubmission, sourceReportReview } from "./source-reports";
function query(request: Request, allowed: string[]) {
  const params = new URL(request.url).searchParams;
  if ([...params.keys()].some((key) => !allowed.includes(key) || params.getAll(key).length !== 1))
    throw new ApplicationError("RF_INVALID_INPUT", 400, "The query is invalid.");
  return Object.fromEntries(
    [...params].map(([key, value]) => [key, key === "limit" ? Number(value) : value]),
  );
}
export async function catalogHttp(
  request: Request,
  resource: "jobs" | "bookmarks" | "admin",
  action: string[],
) {
  const requestId = crypto.randomUUID();
  const send = (data: unknown, status = 200) =>
    Response.json({ data }, { status, headers: privateHeaders(requestId) });
  try {
    if (resource === "jobs" && request.method === "GET") {
      const catalog = publicCatalogContext();
      if (!action.length)
        return Response.json(
          await catalog.list(
            query(request, [
              "q",
              "track",
              "requiredSkill",
              "preferredSkill",
              "specialization",
              "workplace",
              "location",
              "level",
              "sort",
              "freshness",
              "salaryDisclosure",
              "workAuthorizationDisclosure",
              "limit",
              "cursor",
            ]),
          ),
          { headers: privateHeaders(requestId) },
        );
      if (action.length === 1) return send(await catalog.find(action[0]));
      if (action.length === 2 && action[1] === "availability") {
        const { version, source } = query(request, ["version", "source"]);
        if (z.uuid().safeParse(version).success && z.uuid().safeParse(source).success)
          return send(
            await openingAvailability(
              await catalog.find(action[0]),
              String(version),
              String(source),
            ),
          );
      }
      throw new ApplicationError("RF_NOT_FOUND", 404, "The resource is unavailable.");
    }
    const { actor, config, bookmarks, admin, sourceReports } = await privateCatalogContext();
    requireSameOrigin(request, config.appOrigin);
    if (
      resource === "jobs" &&
      request.method === "POST" &&
      action.length === 2 &&
      action[1] === "reports"
    ) {
      const job = z.uuid().safeParse(action[0]);
      if (!job.success) throw new ApplicationError("RF_NOT_FOUND", 404, "The job is unavailable.");
      const input = await readJsonBody(request, sourceReportSubmission);
      return send(await sourceReports.report(job.data, input.sourceId, input.reason));
    }
    if (resource === "bookmarks") {
      if (!action.length && request.method === "GET")
        return Response.json(await bookmarks.list(actor, query(request, ["limit", "cursor"])), {
          headers: privateHeaders(requestId),
        });
      if (action.length === 1) {
        if (!z.uuid().safeParse(action[0]).success)
          throw new ApplicationError("RF_NOT_FOUND", 404, "The job is unavailable.");
        if (request.method === "PUT") {
          if (request.body) await readJsonBody(request, z.object({}).strict());
          return send(await bookmarks.save(actor, action[0]));
        }
        if (request.method === "DELETE") {
          if (request.body) await readJsonBody(request, z.object({}).strict());
          return send(await bookmarks.remove(actor, action[0]));
        }
      }
    }
    if (resource === "admin") {
      const body = () => readJsonBody(request, z.unknown(), 65536);
      if (action.length === 1 && action[0] === "source-reports") {
        if (request.method === "GET") return send(await sourceReports.list());
        if (request.method === "PATCH") {
          const input = await readJsonBody(request, sourceReportReview);
          return send(await sourceReports.review(input.sourceId, input.latestReportAt));
        }
      }
      if (action.length === 2 && action[0] === "employer-checks") {
        if (request.method === "GET")
          return send(await admin.readEmployerPosting(actor, action[1]));
        if (request.method === "PATCH")
          return send(await admin.setEmployerPosting(actor, action[1], await body()));
      }
      if (action.join("/") === "sources" && request.method === "POST")
        return send(await admin.source(actor, await body()), 201);
      if (
        action.length === 3 &&
        action[0] === "sources" &&
        action[2] === "status" &&
        request.method === "POST"
      ) {
        await admin.sourceStatus(actor, action[1], await body());
        return send({ updated: true });
      }
      if (action.join("/") === "jobs" && request.method === "POST")
        return send(await admin.create(actor, await body()), 201);
      if (action.length === 2 && action[0] === "jobs" && request.method === "PATCH")
        return send(await admin.revise(actor, action[1], await body()));
      if (
        action.length === 3 &&
        action[0] === "jobs" &&
        action[2] === "status" &&
        request.method === "POST"
      )
        return send(await admin.transition(actor, action[1], await body()));
      if (action.length >= 3 && action[0] === "jobs" && action[2] === "translations") {
        // POST jobs/:id/translations saves; POST jobs/:id/translations/remove deletes.
        if (action.length === 3 && request.method === "POST") {
          await admin.translate(actor, action[1], await body());
          return send({ translated: true });
        }
        if (action.length === 4 && action[3] === "remove" && request.method === "POST") {
          await admin.removeTranslation(actor, action[1], await body());
          return send({ removed: true });
        }
      }
      if (
        action.length === 3 &&
        action[0] === "jobs" &&
        action[2] === "sources" &&
        request.method === "POST"
      ) {
        await admin.link(actor, action[1], await body());
        return send({ linked: true });
      }
      if (
        action.length === 3 &&
        action[0] === "observations" &&
        action[2] === "record" &&
        request.method === "POST"
      ) {
        await admin.observe(actor, action[1], await body());
        return send({ recorded: true });
      }
    }
    throw new ApplicationError("RF_NOT_FOUND", 404, "The resource is unavailable.");
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
