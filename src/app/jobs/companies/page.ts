import { cache, createElement } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CompanyExplorer } from "@/components/jobs/company-explorer";
import {
  companyGuideSkills,
  companySharing,
  companyShareSkill,
} from "@/modules/jobs/company-share";
import { loadCompanyDirectory } from "@/modules/jobs/company-directory";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { publicCatalogContext } from "@/modules/jobs/server";
import { jobSearchQuery, jobSearchHref, requiredSkillJobsHref } from "@/modules/jobs/search-link";
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// One catalog snapshot for the server-rendered guide and its search metadata.
const directoryFor = cache(async (href: string) => {
  await connection();
  const query = jobSearchQuery(new URL(href, publicSiteOrigin()).searchParams);
  if (!query) return null;
  try {
    return await loadCompanyDirectory(publicCatalogContext(), query);
  } catch {
    return null;
  }
});

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const params = await searchParams;
  const origin = publicSiteOrigin();
  const skill = companyShareSkill(params.requiredSkill);
  const { canonical, image, title, description } = companySharing(origin, skill);
  const keys = Object.keys(params);
  const enabled = process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true";
  const guide =
    enabled && skill && keys.length === 1 ? await directoryFor(requiredSkillJobsHref(skill)) : null;
  const compare = !!(skill && guide && companyGuideSkills(guide.openings).includes(skill));
  const images = [{ url: image, width: 1200, height: 630, alt: title + " | RoleFoundry" }];
  return {
    title,
    description,
    alternates: { canonical },
    robots: {
      index: enabled && process.env.VERCEL_ENV !== "preview" && (!keys.length || compare),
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
  const query = jobSearchQuery(await searchParams);
  const back = query ? jobSearchHref(query) : "/jobs/";
  const directory = query ? await directoryFor(back) : null;
  return createElement(CompanyExplorer, {
    directory,
    origin: publicSiteOrigin(),
    initialSkill: companyShareSkill(query?.requiredSkill),
    invalid: !query,
    back,
    key: back,
  });
}
