import { observeApi } from "@/modules/telemetry/server";
import { operationsHttp } from "@/modules/operations/http";
import { taskReplayHttp } from "@/modules/operations/replay-http";
import { hostedWorkerHttp } from "@/modules/operations/worker-http";
import { automationHttp } from "@/modules/operations/automation-http";
export const maxDuration = 300;
export const runtime = "nodejs";
export async function GET(request: Request, context: { params: Promise<{ action?: string[] }> }) {
  return observeApi("admin.operations", request, async () => {
    const action = (await context.params).action ?? [];
    if (action.length === 1 && action[0] === "automation") return automationHttp(request);
    return action[2] === "replay"
      ? taskReplayHttp(request, action)
      : operationsHttp(request, action);
  });
}

export async function POST(request: Request, context: { params: Promise<{ action?: string[] }> }) {
  return observeApi("admin.operations", request, async () => {
    const action = (await context.params).action ?? [];
    return action.length === 1 && action[0] === "pulse"
      ? hostedWorkerHttp(request)
      : taskReplayHttp(request, action);
  });
}
