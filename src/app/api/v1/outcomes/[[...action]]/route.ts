import { observeApi } from "@/modules/telemetry/server";
import { outcomesHttp } from "@/modules/outcomes/http";
export const runtime = "nodejs";
export async function GET(request: Request, context: { params: Promise<{ action?: string[] }> }) {
  return observeApi("outcomes", request, async () =>
    outcomesHttp(request, (await context.params).action ?? []),
  );
}
export const POST = GET;
export const PATCH = GET;
export const DELETE = GET;
