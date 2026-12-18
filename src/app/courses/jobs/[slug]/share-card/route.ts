import { guideSlug, loadGuides } from "@/modules/learning/course-guide";
import { publicLearningContext } from "@/modules/learning/server";
import { courseGuideCard } from "@/modules/learning/course-guide-card";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const missing = () =>
    new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  if (
    process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true" ||
    !guideSlug.test(slug) ||
    new URL(request.url).search
  )
    return missing();
  const course = (await loadGuides(publicLearningContext())).get(slug);
  return course ? courseGuideCard(course) : missing();
}
