import { observeApi } from "@/modules/telemetry/server";
import { interviewHttp } from "@/modules/interview/http";
export const dynamic = "force-dynamic";
export const maxDuration = 150;
async function handle(request: Request, context: { params: Promise<{ action?: string[] }> }) {
  return observeApi("interviews", request, async () =>
    interviewHttp(request, (await context.params).action || []),
  );
}
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
