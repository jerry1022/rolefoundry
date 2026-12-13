import { RolePractice } from "@/components/career/role-practice";
import { rolePractice as zhPractice } from "@/lib/messages/zh-TW/role-practice";
import { rolePractice as jaPractice } from "@/lib/messages/ja/role-practice";
import { rolePracticeHref } from "./role-practice";
import "server-only";
import { createElement, Fragment } from "react";
import { learningActivity } from "@/lib/public-discovery";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LabLibrary } from "@/components/career/lab-library";
import { roleLabs as zhLabs } from "@/lib/messages/zh-TW/role-labs";
import { roleLabs as jaLabs } from "@/lib/messages/ja/role-labs";
import { labLibraryHref } from "./lab-quiz";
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
  return metadata(locale, origin, title, description, roleFinderHref, "role-finder");
}
export async function labLibraryMetadata(props: Props): Promise<Metadata> {
  return libraryDetails(await route(props));
}
function libraryDetails({ locale, origin }: Awaited<ReturnType<typeof route>>) {
  const messages = locale === "zh-TW" ? zhLabs : locale === "ja" ? jaLabs : undefined;
  const title = "10 AI portfolio projects to try in your browser";
  const description =
    "Read a small dataset, make a decision and see the reasoning. Take the CSV or Python notebook and study the skill on DeepLearning.AI.";
  return metadata(
    locale,
    origin,
    messages?.[title] ?? title,
    messages?.[description] ?? description,
    labLibraryHref,
    "portfolio-labs",
  );
}
function metadata(
  locale: Parameters<typeof roleFinderHref>[0],
  origin: string,
  title: string,
  description: string,
  href: (locale: Parameters<typeof roleFinderHref>[0]) => string,
  image: string,
) {
  const canonical = origin + href(locale);
  const images = [
    {
      url:
        image === "social-card"
          ? origin + "/social-card.svg"
          : origin + "/" + image + "/" + locale.toLowerCase() + ".jpg",
      width: 1200,
      height: 630,
      alt: title,
    },
  ];
  const english = origin + href("en");
  return {
    title,
    description,
    alternates: {
      canonical,
      languages: {
        en: english,
        "zh-TW": origin + href("zh-TW"),
        ja: origin + href("ja"),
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
  } satisfies Metadata;
}
export async function roleFinderPage(props: Props) {
  const { locale, origin, messages } = await route(props);
  const link = "Explore 10 projects without writing code";
  return createElement(RoleFinder, {
    key: locale,
    initial: locale,
    origin,
    messages: messages
      ? { ...messages, [link]: locale === "zh-TW" ? zhLabs[link] : jaLabs[link] }
      : undefined,
  });
}
export async function labLibraryPage(props: Props) {
  const info = await route(props);
  const { locale, origin } = info;
  return createElement(
    Fragment,
    null,
    learningActivity(libraryDetails(info), locale, "Portfolio exercise"),
    createElement(LabLibrary, {
      key: locale,
      initial: locale,
      origin,
      messages: locale === "zh-TW" ? zhLabs : locale === "ja" ? jaLabs : undefined,
    }),
  );
}

async function practiceDetails(props: Props) {
  const { locale, origin } = await route(props);
  const messages = locale === "zh-TW" ? zhPractice : locale === "ja" ? jaPractice : undefined;
  const title = "9 interview questions for AI careers";
  const description =
    "Practice data engineering, AI operations and design interviews. Answer a follow-up, review your reasoning and find a related DeepLearning.AI course.";
  const meta = metadata(
    locale,
    origin,
    messages?.[title] ?? title,
    messages?.[description] ?? description,
    rolePracticeHref,
    "social-card",
  );
  return { messages, locale, origin, meta };
}
export async function rolePracticeMetadata(props: Props): Promise<Metadata> {
  return (await practiceDetails(props)).meta;
}
export async function rolePracticePage(props: Props) {
  const { locale, origin, messages, meta } = await practiceDetails(props);
  return createElement(
    Fragment,
    null,
    learningActivity(meta, locale, "Interview practice"),
    createElement(RolePractice, { key: locale, initial: locale, origin, messages }),
  );
}
