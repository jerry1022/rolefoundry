import { observeApi } from "@/modules/telemetry/server";
import { notificationHttp } from "@/modules/notifications/http";
export const runtime = "nodejs";
export async function GET(request: Request) {
  return observeApi("notifications", request, () => notificationHttp(request));
}
export const PATCH = GET;
