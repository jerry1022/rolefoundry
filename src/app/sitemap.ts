import type { MetadataRoute } from "next";
import { publicCatalogContext } from "@/modules/jobs/server";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { publicRoleSitemap } from "@/modules/jobs/sitemap";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return publicRoleSitemap(
    process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" ? publicCatalogContext() : null,
    publicSiteOrigin(),
  );
}
