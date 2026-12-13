import { siteIdentity } from "@/lib/public-discovery";
import { Suspense } from "react";
import { CareerOpenings } from "@/components/career/openings";
import { CareerHome } from "@/components/career/entry";
import { connection } from "next/server";
import { homeRolePreviews } from "@/modules/jobs/home-preview";
import { publicHomeMetadata } from "@/modules/jobs/home-metadata";
export const metadata =
  process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" ? publicHomeMetadata("en") : {};
export default function HomePage() {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") return <CareerHome />;
  return (
    <>
      {siteIdentity()}
      <CareerHome>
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
