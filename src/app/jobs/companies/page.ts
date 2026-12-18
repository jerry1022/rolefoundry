import { createElement } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CompanyExplorer } from "@/components/jobs/company-explorer";
import { loadCompanyDirectory, type CompanyDirectory } from "@/modules/jobs/company-directory";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { publicCatalogContext } from "@/modules/jobs/server";
import { jobSearchQuery, jobSearchHref } from "@/modules/jobs/search-link";
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const url = publicSiteOrigin() + "/jobs/companies/";
  const title = "Companies hiring for AI jobs";
  const description =
    "Explore AI openings by company. Compare remote roles, salary disclosure and recent source checks, then practice for an opening.";
  return {
    title,
    description,
    alternates: { canonical: url },
    robots: {
      index: process.env.VERCEL_ENV !== "preview" && !Object.keys(await searchParams).length,
      follow: true,
    },
    openGraph: { title, description, url },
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
    invalid: !query,
    back: query ? jobSearchHref(query) : "/jobs/",
  });
}
