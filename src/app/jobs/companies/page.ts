import { createElement } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CompanyExplorer } from "@/components/jobs/company-explorer";
import { companySharing, companyShareSkill } from "@/modules/jobs/company-share";
import { loadCompanyDirectory, type CompanyDirectory } from "@/modules/jobs/company-directory";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { publicCatalogContext } from "@/modules/jobs/server";
import { jobSearchQuery, jobSearchHref } from "@/modules/jobs/search-link";
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const params = await searchParams;
  const origin = publicSiteOrigin();
  const skill = companyShareSkill(params.requiredSkill);
  const { canonical, image, title, description } = companySharing(origin, skill);
  const images = [{ url: image, width: 1200, height: 630, alt: title + " | RoleFoundry" }];
  return {
    title,
    description,
    alternates: { canonical: origin + "/jobs/companies/" },
    robots: {
      index: process.env.VERCEL_ENV !== "preview" && !Object.keys(params).length,
      follow: true,
    },
    openGraph: {
      title,
      description,
      url: canonical,
      images,
      siteName: "RoleFoundry",
      type: "website",
    },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export default async function Companies({ searchParams }: Props) {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") notFound();
  await connection();
  const query = jobSearchQuery(await searchParams);
  let directory: CompanyDirectory | null = null;
  if (query) {
    try {
      directory = await loadCompanyDirectory(publicCatalogContext(), query);
    } catch {
      // The client offers a normal reload and a link back to the same filters.
    }
  }
  return createElement(CompanyExplorer, {
    directory,
    origin: publicSiteOrigin(),
    initialSkill: companyShareSkill(query?.requiredSkill),
    invalid: !query,
    back: query ? jobSearchHref(query) : "/jobs/",
  });
}
