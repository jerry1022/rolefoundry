import { CareerHome } from "@/components/career/entry";
import { connection } from "next/server";
import { publicCatalogContext } from "@/modules/jobs/server";
import { publicRolePreview } from "@/modules/jobs/preview";
export default async function HomePage() {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") return <CareerHome />;
  await connection();
  try {
    const page = await publicCatalogContext().list({ limit: 12 });
    const roles = page.data
      .filter(
        (job) =>
          job.sources.some((s) => !s.isDemo) &&
          (!job.expiresAt || Date.parse(job.expiresAt) > Date.now()),
      )
      .slice(0, 6)
      .map(publicRolePreview);
    return <CareerHome roles={roles} />;
  } catch {
    return <CareerHome catalogError />;
  }
}
