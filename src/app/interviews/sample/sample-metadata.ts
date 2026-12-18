import type { Metadata } from "next";
import type { Locale } from "@/lib/i18n";
import { sampleHref } from "@/modules/interview/sample-href";
import type { sampleText } from "@/components/interview/sample-text";
import { publicSiteOrigin } from "@/modules/jobs/public-site";

export function sampleMetadata(locale: Locale, copy: ReturnType<typeof sampleText>): Metadata {
  const url = (language: Locale) => publicSiteOrigin() + sampleHref(language);
  const title = copy.title;
  const description = copy.summary;
  const canonical = url(locale);
  return {
    title,
    description,
    alternates: {
      canonical,
      languages: { en: url("en"), "zh-TW": url("zh-TW"), ja: url("ja"), "x-default": url("en") },
    },
    robots: { index: process.env.VERCEL_ENV !== "preview", follow: true },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: "RoleFoundry",
      type: "website",
      locale: { en: "en_US", "zh-TW": "zh_TW", ja: "ja_JP" }[locale],
    },
  };
}
