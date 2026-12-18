import "server-only";
import { currentReportBudget } from "./report-budget";
import { interviewCreditModeSchema } from "./credit-checkout";
import { z } from "zod";
import { identityContext } from "../identity/server";
import { gatewayRuntimeFromEnvironment } from "../gateway/adapters/runtime";
import { parseGatewayPolicy, routeRecipients } from "../gateway/policy";
import { errorResponse, privateHeaders, readJsonBody, requireSameOrigin } from "../platform/http";
import { ApplicationError } from "../platform/errors";
import { InterviewService } from "./service";
import {
  GatewayInterviewAnalyzer,
  PublishedInterviewCourses,
  SupabaseInterviewRepository,
} from "./adapters/supabase";
import { startSchema, saveSchema, practiceUpdateSchema } from "./model";
import { portfolioFromPractice } from "./practice-portfolio";
import { coachingInput } from "./coaching";
import { coachInterview } from "./adapters/coaching";
import {
  interviewCreditAction,
  interviewCreditCheckoutMode,
  reportFunding,
  interviewCreditMode,
} from "./credit-http";
export async function interviewHttp(request: Request, action: string[]) {
  const requestId = crypto.randomUUID();
  const send = (data: unknown, status = 200) =>
    Response.json({ data }, { status, headers: privateHeaders(requestId) });
  try {
    if (action.length === 1 && action[0] === "paddle-webhook")
      return send(await interviewCreditAction(request, "paddle-webhook"));
    const identity = await identityContext();
    requireSameOrigin(request, identity.config.appOrigin);
    const actor = await identity.service.currentActor();
    if (action.length === 1 && action[0] === "credit-history")
      return send(
        await interviewCreditAction(request, "credit-history", { identity, ownerId: actor.userId }),
      );

    const privileged = identity.privileged();
    const runtime = gatewayRuntimeFromEnvironment(privileged);
    const policy = parseGatewayPolicy(process.env.ROLEFOUNDRY_AI_POLICY);
    let approvals: ReturnType<typeof identity.service.policies> | undefined;
    const approvedRecipients = async (purpose: "interview.report" | "interview.coach") => {
      const route = policy.routes[purpose];
      if (!route || !runtime.enabled(purpose)) return false;
      const approved =
        (await (approvals ??= identity.service.policies())).find((p) => p.purpose === "interview")
          ?.recipients ?? [];
      return routeRecipients(route).every((recipient) => approved.includes(recipient));
    };
    const service = new InterviewService(
      new SupabaseInterviewRepository(identity.client, privileged),
      new GatewayInterviewAnalyzer(runtime),
      new PublishedInterviewCourses(identity.client),
    );
    const reportEnabled = async () =>
      service.enabled() && (await approvedRecipients("interview.report"));
    if (action.length === 1 && action[0] === "report-budget" && request.method === "GET") {
      if (!(await reportEnabled()))
        throw new ApplicationError("RF_NOT_CONFIGURED", 503, "Report planning is unavailable.");
      const [usage, funding] = await Promise.all([
        identity.service.usage(actor),
        reportFunding(identity.client),
      ]);
      const allowances = usage.filter((row) => row.feature === "interview");
      const snapshot = { ownerId: actor.userId, allowance: allowances[0], funding };
      if (allowances.length !== 1 || !currentReportBudget(snapshot, actor.userId, Date.now()))
        throw new ApplicationError("RF_NOT_CONFIGURED", 503, "Report planning is unavailable.");
      return send(snapshot);
    }
    if (
      action.length === 1 &&
      (action[0] === "credit-wallet" ||
        action[0] === "credit-checkout" ||
        action[0] === "credit-reconcile")
    )
      return send(
        await interviewCreditAction(request, action[0], {
          identity,
          ownerId: actor.userId,
          reportEnabled,
        }),
      );
    if (action.length === 0 && request.method === "GET") {
      const route = policy.routes["interview.report"];
      const canReport = await reportEnabled();
      const checkoutMode = canReport ? interviewCreditCheckoutMode() : undefined;
      const historyMode = interviewCreditMode();
      const walletMode = canReport && historyMode === "live" ? historyMode : checkoutMode;
      return send({
        ownerId: actor.userId,
        sessions: await service.list(),
        reportEnabled: canReport,
        creditCheckoutEnabled: Boolean(checkoutMode),
        creditCheckoutMode: checkoutMode,
        creditWalletMode: walletMode,
        creditHistoryEnabled: Boolean(historyMode),
        creditHistoryMode: historyMode,
        coachingEnabled: await approvedRecipients("interview.coach"),
        recipients: route ? routeRecipients(route) : [],
      });
    }
    if (action.length === 0 && request.method === "POST")
      return send(
        await service.create(
          await readJsonBody(request, startSchema),
          request.headers.get("idempotency-key") || "",
        ),
        201,
      );
    if (!z.uuid().safeParse(action[0]).success)
      throw new ApplicationError("RF_NOT_FOUND", 404, "The resource is unavailable.");
    if (action.length === 1 && request.method === "GET") return send(await service.find(action[0]));
    if (
      action.length === 4 &&
      action[1] === "practice" &&
      action[3] === "portfolio" &&
      request.method === "GET"
    ) {
      if (!/^[0-5]$/.test(action[2]))
        throw new ApplicationError("RF_NOT_FOUND", 404, "The resource is unavailable.");
      const draft = portfolioFromPractice(
        await service.find(action[0]),
        Number(action[2]),
        actor.userId,
      );
      if (!draft) throw new ApplicationError("RF_NOT_FOUND", 404, "The resource is unavailable.");
      return send(draft);
    }
    if (action.length === 2 && action[1] === "coach" && request.method === "POST") {
      if (!(await approvedRecipients("interview.coach")))
        throw new ApplicationError(
          "RF_NOT_CONFIGURED",
          503,
          "This service is not configured for this deployment.",
        );
      await coachInterview(
        privileged,
        runtime,
        action[0],
        actor.userId,
        await readJsonBody(request, coachingInput),
        AbortSignal.any([request.signal, AbortSignal.timeout(120000)]),
      );
      return send(await service.find(action[0]));
    }
    if (action.length === 1 && request.method === "DELETE") {
      await service.delete(action[0]);
      return send({ deleted: true });
    }
    if (action.length === 2 && action[1] === "answers" && request.method === "PATCH")
      return send(await service.save(action[0], await readJsonBody(request, saveSchema, 180000)));
    if (action.length === 2 && action[1] === "practice" && request.method === "PATCH")
      return send(
        await service.practice(action[0], await readJsonBody(request, practiceUpdateSchema)),
      );
    if (action.length === 2 && action[1] === "finish" && request.method === "POST") {
      const input = await readJsonBody(
        request,
        z.object({ expectedRevision: z.number().int().positive() }).strict(),
      );
      return send(await service.seal(action[0], input.expectedRevision));
    }
    if (action.length === 2 && action[1] === "report" && request.method === "POST") {
      if (!(await approvedRecipients("interview.report")))
        throw new ApplicationError(
          "RF_NOT_CONFIGURED",
          503,
          "This service is not configured for this deployment.",
        );
      const input = await readJsonBody(
        request,
        z
          .object({
            usePurchasedCredit: z.literal(true).optional(),
            expectedCreditMode: interviewCreditModeSchema.optional(),
          })
          .strict(),
      );
      const creditMode = input.usePurchasedCredit ? interviewCreditMode() : undefined;
      if (input.usePurchasedCredit && !creditMode)
        throw new ApplicationError(
          "RF_NOT_CONFIGURED",
          503,
          "This service is not configured for this deployment.",
        );
      if (creditMode && (input.expectedCreditMode ?? "sandbox") !== creditMode)
        throw new ApplicationError(
          "RF_CONFLICT",
          409,
          "The credit checkout changed. Refresh before trying again.",
        );
      return send(
        await service.report(
          action[0],
          actor.userId,
          AbortSignal.any([request.signal, AbortSignal.timeout(120000)]),
          creditMode,
        ),
      );
    }
    throw new ApplicationError("RF_NOT_FOUND", 404, "The resource is unavailable.");
  } catch (error) {
    return errorResponse(
      error instanceof z.ZodError
        ? new ApplicationError("RF_INVALID_INPUT", 400, "The request is invalid.")
        : error,
      requestId,
    );
  }
}
