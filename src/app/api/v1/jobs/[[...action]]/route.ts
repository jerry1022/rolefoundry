import { observeApi } from "@/modules/telemetry/server";
import { catalogHttp } from "@/modules/jobs/http";
export const dynamic = "force-dynamic";
async function handle(request: Request, context: { params: Promise<{ action?: string[] }> }) {
  return observeApi("jobs", request, async () => {
    return catalogHttp(request, "jobs", (await context.params).action || []);
  });
}

export { handle as GET, handle as POST };
