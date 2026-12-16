import { courseTrailCard } from "@/modules/learning/course-trail-card";
import { courseTrailFor } from "@/modules/learning/course-trails";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const trail = courseTrailFor((await params).slug);
  if (!trail || process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") {
    return new Response(null, { status: 404 });
  }
  return courseTrailCard(trail);
}
