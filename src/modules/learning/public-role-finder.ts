import "server-only";
import { createElement } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RoleFinder } from "@/components/career/role-finder";
import { roleFinder as zh } from "@/lib/messages/zh-TW/role-finder";
import { roleFinder as ja } from "@/lib/messages/ja/role-finder";
import { publicSiteOrigin } from "../jobs/public-site";
import { roleFinderHref } from "./role-finder";

type Props = { params: Promise<{ language?: string }> };
async function route({ params }: Props) {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") notFound();
  const { language } = await params;
  const locale =
    language === undefined
      ? "en"
      : language === "zh-tw"
        ? "zh-TW"
        : language === "ja"
          ? "ja"
          : notFound();
  const origin = publicSiteOrigin();
  return {
    locale,
    origin,
    messages: locale === "ja" ? ja : locale === "zh-TW" ? zh : undefined,
  } as const;
}
export async function roleFinderMetadata(props: Props): Promise<Metadata> {
  const { locale, origin, messages } = await route(props);
  const question = "Which AI role should I try?";
  const overview =
    "Choose two tasks to explore one of ten AI careers. Get a project idea, an interview question and a DeepLearning.AI course.";
  const title = messages?.[question] ?? question;
  const description = messages?.[overview] ?? overview;
  const canonical = origin + roleFinderHref(locale);
  const images = [
    {
      url: origin + "/role-finder/" + locale.toLowerCase() + ".jpg",
      width: 1200,
      height: 630,
      alt: title,
    },
  ];
  const english = origin + roleFinderHref("en");
  return {
    title,
    description,
    alternates: {
      canonical,
      languages: {
        en: english,
        "zh-TW": origin + roleFinderHref("zh-TW"),
        ja: origin + roleFinderHref("ja"),
        "x-default": english,
      },
    },
    robots: { index: process.env.VERCEL_ENV !== "preview", follow: true },
    twitter: { card: "summary_large_image", title, description, images },
    openGraph: {
      images,
      title,
      description,
      url: canonical,
      siteName: "RoleFoundry",
      type: "website",
      locale: { en: "en_US", "zh-TW": "zh_TW", ja: "ja_JP" }[locale],
    },
  };
}
export async function roleFinderPage(props: Props) {
  const { locale, origin, messages } = await route(props);
  return createElement(RoleFinder, { key: locale, initial: locale, origin, messages });
}
