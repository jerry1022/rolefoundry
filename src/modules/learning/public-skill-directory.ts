import "server-only";
import { cache, createElement } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { SkillDirectoryPage } from "@/components/learning/skill-directory";
import { loadCompanyDirectory } from "../jobs/company-directory";
import { cityLanguages } from "../jobs/city-guide";
import { publicCatalogContext } from "../jobs/server";
import { publicSiteOrigin } from "../jobs/public-site";
import { publicLearningContext } from "./server";
import { loadGuides } from "./course-guide";
import { skillDirectory, skillDirectoryHref } from "./skill-directory";
import { directoryCopy } from "./skill-directory-copy";

type Props = { params: Promise<{ language?: string }> };
const snapshot = cache(async () => {
  await connection();
  try {
    const [guides, directory] = await Promise.all([
      loadGuides(publicLearningContext()),
      loadCompanyDirectory(publicCatalogContext(), { q: "", limit: 20 }),
    ]);
    return skillDirectory(guides, directory);
  } catch {
    return null;
  }
});
async function details({ params }: Props) {
  const { language } = await params;
  const initial = cityLanguages.find((locale) =>
    locale === "en" ? language === undefined : language === locale.toLowerCase(),
  );
  if (!initial || process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") notFound();
  return { initial, data: await snapshot() };
}
export async function generateMetadata(props: Props): Promise<Metadata> {
  const { initial, data } = await details(props);
  const { title, description } = directoryCopy[initial];
  const origin = publicSiteOrigin();
  const canonical = origin + skillDirectoryHref(initial);
  const images = [
    {
      url: origin + "/skill-directory/" + initial.toLowerCase() + ".jpg",
      width: 1200,
      height: 630,
      alt: title + " " + description,
    },
  ];
  const languages = Object.fromEntries(
    cityLanguages.map((locale) => [locale, origin + skillDirectoryHref(locale)]),
  );
  languages["x-default"] = languages.en;
  return {
    title,
    description,
    alternates: { canonical, languages },
    robots: {
      index: !!data?.roles.length && !data.partial && process.env.VERCEL_ENV !== "preview",
      follow: true,
    },
    openGraph: {
      images,
      title,
      description,
      url: canonical,
      type: "website",
      siteName: "RoleFoundry",
      locale: { en: "en_US", "zh-TW": "zh_TW", ja: "ja_JP" }[initial],
    },
    twitter: { title, description, card: "summary_large_image", images },
  };
}
export default async function Page(props: Props) {
  return createElement(SkillDirectoryPage, {
    ...(await details(props)),
    origin: publicSiteOrigin(),
  });
}
