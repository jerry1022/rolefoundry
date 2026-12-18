import "server-only";
import { cache, createElement } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { RemoteGuide } from "@/components/jobs/remote-guide";
import { publicCatalogContext } from "./server";
import { publicSiteOrigin } from "./public-site";
import { loadCatalogWindow } from "./company-directory";
import { cityLanguages, employerCount } from "./city-guide";
import { remoteGuideHref, remoteOpenings, remoteQuery } from "./remote-guide";
import { remoteCopy } from "./remote-copy";

type Props = { params: Promise<{ language?: string }> };
const snapshot = cache(async () => {
  await connection();
  try {
    const { jobs, partial } = await loadCatalogWindow(publicCatalogContext(), remoteQuery());
    return { openings: remoteOpenings(jobs, Date.now()), partial, unavailable: false };
  } catch {
    return { openings: [], partial: true, unavailable: true };
  }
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
  const { initial, openings, partial } = await details(props);
  const origin = publicSiteOrigin();
  const canonical = origin + remoteGuideHref(initial);
  const languages = Object.fromEntries(
    cityLanguages.map((locale) => [locale, origin + remoteGuideHref(locale)]),
  );
  languages["x-default"] = languages.en;
  const { title, description } = remoteCopy(initial);
  return {
    title,
    description,
    alternates: { canonical, languages },
    robots: {
      index: !partial && employerCount(openings) >= 2 && process.env.VERCEL_ENV !== "preview",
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

export default async function PublicRemoteGuide(props: Props) {
  return createElement(RemoteGuide, await details(props));
}
