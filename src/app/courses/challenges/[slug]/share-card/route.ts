import { challengeFor } from "@/modules/learning/interview-challenges";
import { challengeCard } from "@/modules/learning/challenge-card";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const item = challengeFor((await params).slug);
  if (!item || process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") {
    return new Response(null, { status: 404 });
  }
  return challengeCard(item);
}
