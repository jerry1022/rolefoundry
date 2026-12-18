import { companyShareSkill } from "@/modules/jobs/company-share";
import { companyCard } from "@/modules/jobs/company-share-card";

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const skill = companyShareSkill(params.get("skill"));
  if (
    process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true" ||
    (params.size && (params.size !== 1 || !skill))
  ) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return companyCard(skill);
}
