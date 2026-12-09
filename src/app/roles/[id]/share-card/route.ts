import { renderRoleShareCard } from "@/modules/jobs/share-card-image";
import { loadPublicRole } from "@/modules/jobs/public-role-loader";
import { hasRoleShareCard } from "@/modules/jobs/share-card";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const job = await loadPublicRole((await params).id);
  if (!job || !hasRoleShareCard(job)) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return renderRoleShareCard(job);
}
