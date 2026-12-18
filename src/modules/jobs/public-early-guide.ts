import "server-only";
import { cache, createElement } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { EarlyGuide } from "@/components/jobs/early-guide";
import { publicCatalogContext } from "./server";
import { publicSiteOrigin } from "./public-site";
import { cityLanguages } from "./city-guide";
import { earlyGuideHref, loadEarlyGuide } from "./early-career";
import { earlyCopy } from "./early-copy";

type Props = { params: Promise<{ language?: string }> };
const snapshot = cache(async () => {
  await connection();
  return loadEarlyGuide(publicCatalogContext());
});
async function details({ params }: Props) {
  const { language } = await params;
  const initial = cityLanguages.find((locale) =>
    locale === "en" ? language === undefined : language === locale.toLowerCase(),
  );
  if (!initial || process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") notFound();
  return { initial, ...(await snapshot()) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { initial, indexable } = await details(props);
  const origin = publicSiteOrigin();
  const canonical = origin + earlyGuideHref(initial);
  const languages = Object.fromEntries(
    cityLanguages.map((locale) => [locale, origin + earlyGuideHref(locale)]),
  );
  languages["x-default"] = languages.en;
  const { title, description } = earlyCopy(initial);
  return {
    title,
    description,
    alternates: { canonical, languages },
    robots: {
      index: indexable && process.env.VERCEL_ENV !== "preview",
      follow: true,
    },
    openGraph: {
      title,
      description,
      type: "website",
      url: canonical,
      siteName: "RoleFoundry",
      locale: initial === "en" ? "en_US" : initial === "ja" ? "ja_JP" : "zh_TW",
    },
    twitter: { title, description, card: "summary" },
  };
}

export default async function PublicEarlyGuide(props: Props) {
  return createElement(EarlyGuide, await details(props));
}
