import { siteIdentity } from "@/lib/public-discovery";
import { Suspense } from "react";
import { CareerOpenings } from "@/components/career/openings";
import { CareerHome } from "@/components/career/entry";
import { connection } from "next/server";
import { InteractiveHighlights } from "@/components/career/interactive-highlights";
import { homeRolePreviews, homeSearchSummary } from "@/modules/jobs/home-preview";
import { publicHomeMetadata } from "@/modules/jobs/home-metadata";
export const metadata =
  process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" ? publicHomeMetadata("en") : {};
export default function HomePage() {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") return <CareerHome />;
  return (
    <>
      {siteIdentity()}
      <CareerHome
        highlights={
          <Suspense fallback={<InteractiveHighlights />}>
            <RecentSearches />
          </Suspense>
        }
      >
        <Suspense fallback={<CareerOpenings loading />}>
          <RecentOpenings />
        </Suspense>
      </CareerHome>
    </>
  );
}
async function RecentOpenings() {
  await connection();
  try {
    const roles = await homeRolePreviews();
    return <CareerOpenings roles={roles} />;
  } catch {
    return <CareerOpenings catalogError />;
  }
}

async function RecentSearches() {
  await connection();
  return <InteractiveHighlights summary={await homeSearchSummary()} />;
}
