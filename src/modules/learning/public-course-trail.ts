import "server-only";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createElement, Fragment } from "react";
import type { Locale } from "@/lib/i18n";
import { challenges as zhChallenges } from "@/lib/messages/zh-TW/challenges";
import { challenges as jaChallenges } from "@/lib/messages/ja/challenges";
import { courseTrails as zhTrails } from "@/lib/messages/zh-TW/course-trails";
import { courseTrails as jaTrails } from "@/lib/messages/ja/course-trails";
import { interview as zhInterview } from "@/lib/messages/zh-TW/interview";
import { interview as jaInterview } from "@/lib/messages/ja/interview";
import { landing as zhLanding } from "@/lib/messages/zh-TW/landing";
import { landing as jaLanding } from "@/lib/messages/ja/landing";
import { learningWorkspace as zhLearning } from "@/lib/messages/zh-TW/learning-workspace";
import { learningWorkspace as jaLearning } from "@/lib/messages/ja/learning-workspace";
import { roleFinder as zhRoles } from "@/lib/messages/zh-TW/role-finder";
import { roleFinder as jaRoles } from "@/lib/messages/ja/role-finder";
import { warmup as zhWarmup } from "@/lib/messages/zh-TW/warmup";
import { warmup as jaWarmup } from "@/lib/messages/ja/warmup";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { CourseTrailIndex, CourseTrailPage } from "@/components/learning/course-trail";
import {
  courseTrailFor,
  courseTrailHref,
  courseTrailIndexHref,
  courseTrailLocale,
  courseTrailOfficialUrl,
  courseTrails,
  type PublishedCourseTrail,
} from "./course-trails";

const titleKey = "Learn it on DeepLearning.AI. Practice it here.";
const descriptionKey =
  "A short official lesson, then an original question. No account. RoleFoundry is independent of DeepLearning.AI.";
const qaKey = "Read this course\u2019s Q&A on DeepLearning.AI";

function pack(locale: "zh-TW" | "ja"): Record<string, string> {
  const zh = locale === "zh-TW";
  const challenges = (zh ? zhChallenges : jaChallenges) as Record<string, string>;
  const messages: Record<string, string> = {
    ...(zh ? zhTrails : jaTrails),
    ...(zh ? zhLanding : jaLanding),
    "Study on DeepLearning.AI": (zh ? zhRoles : jaRoles)["Study on DeepLearning.AI"],
    "Opens in a new tab": (zh ? zhWarmup : jaWarmup)["Opens in a new tab"],
    "{minutes} minutes": (zh ? zhInterview : jaInterview)["{minutes} minutes"],
    "Suggested lesson · {n} min": challenges["Suggested lesson · {n} min"],
    [qaKey]: challenges[qaKey],
    "Practice evaluating AI agents": (zh ? zhLearning : jaLearning)[
      "Practice evaluating AI agents"
    ],
    "Practice validating a SQL join": (zh ? zhLearning : jaLearning)[
      "Practice validating a SQL join"
    ],
    "Practice LLM regression testing": (zh ? zhLearning : jaLearning)[
      "Practice LLM regression testing"
    ],
  };
  for (const [key, value] of Object.entries(messages)) {
    if (!value) throw new Error(`Missing study trail translation: ${key}`);
  }
  return messages;
}

function phrase(locale: Locale, key: string) {
  if (locale === "en") return key;
  return pack(locale)[key] || key;
}

function jsonLd(value: Record<string, unknown>) {
  const json = JSON.stringify({ "@context": "https://schema.org", ...value }).replaceAll(
    "<",
    "\\u003c",
  );
  return createElement("script", {
    type: "application/ld+json",
    dangerouslySetInnerHTML: { __html: json },
  });
}

function languages(pathFor: (locale: Locale) => string, origin: string) {
  return {
    en: origin + pathFor("en"),
    "zh-TW": origin + pathFor("zh-TW"),
    ja: origin + pathFor("ja"),
    "x-default": origin + pathFor("en"),
  };
}

function indexMeta(locale: Locale, origin: string): Metadata {
  const title = phrase(locale, titleKey);
  const description = phrase(locale, descriptionKey);
  const canonical = origin + courseTrailIndexHref(locale);
  return {
    title,
    description,
    alternates: { canonical, languages: languages(courseTrailIndexHref, origin) },
    robots: { index: process.env.VERCEL_ENV !== "preview", follow: true },
    openGraph: {
      type: "website",
      title,
      description,
      url: canonical,
      siteName: "RoleFoundry",
      locale: { en: "en_US", "zh-TW": "zh_TW", ja: "ja_JP" }[locale],
    },
    twitter: { card: "summary", title, description },
  };
}

function detailMeta(trail: PublishedCourseTrail, locale: Locale, origin: string): Metadata {
  const title = phrase(locale, trail.hook);
  const description = phrase(locale, trail.detail);
  const canonical = origin + courseTrailHref(trail, locale);
  const image = {
    url: `${canonical}share-card/`,
    width: 1200,
    height: 630,
    alt: title,
  };
  return {
    title,
    description,
    alternates: {
      canonical,
      languages: languages((code) => courseTrailHref(trail, code), origin),
    },
    robots: { index: process.env.VERCEL_ENV !== "preview", follow: true },
    openGraph: {
      type: "website",
      title,
      description,
      url: canonical,
      siteName: "RoleFoundry",
      images: [image],
      locale: { en: "en_US", "zh-TW": "zh_TW", ja: "ja_JP" }[locale],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

function requireCatalog(locale: Locale) {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") notFound();
  return { locale, origin: publicSiteOrigin() };
}

export function trailIndexMetadata(locale: Locale) {
  const { origin } = requireCatalog(locale);
  return indexMeta(locale, origin);
}

export function publicTrailIndex(locale: Locale) {
  const { origin } = requireCatalog(locale);
  const meta = indexMeta(locale, origin);
  const initial = locale === "en" ? undefined : pack(locale);
  return createElement(
    Fragment,
    null,
    jsonLd({
      "@type": "ItemList",
      name: meta.title,
      description: meta.description,
      inLanguage: locale,
      url: origin + courseTrailIndexHref(locale),
      itemListElement: courseTrails.map((trail, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: phrase(locale, trail.hook),
        url: origin + courseTrailHref(trail, locale),
      })),
    }),
    createElement(CourseTrailIndex, { locale, initial }),
  );
}

type TrailProps = { params: Promise<{ slug: string; language?: string }> };

async function resolve({ params }: TrailProps) {
  const { slug, language } = await params;
  const locale = courseTrailLocale(language);
  const trail = courseTrailFor(slug);
  if (!locale || !trail) notFound();
  return { ...requireCatalog(locale), trail };
}

export async function trailMetadata(props: TrailProps) {
  const { trail, locale, origin } = await resolve(props);
  return detailMeta(trail, locale, origin);
}

export async function publicTrail(props: TrailProps) {
  const { trail, locale, origin } = await resolve(props);
  const meta = detailMeta(trail, locale, origin);
  const initial = locale === "en" ? undefined : pack(locale);
  return createElement(
    Fragment,
    null,
    jsonLd({
      "@type": "LearningResource",
      name: meta.title,
      description: meta.description,
      inLanguage: locale,
      url: origin + courseTrailHref(trail, locale),
      learningResourceType: "Study trail",
      interactivityType: "active",
      isAccessibleForFree: true,
      provider: { "@type": "Organization", name: "RoleFoundry", url: origin + "/" },
      isBasedOn: {
        "@type": "Course",
        name: trail.course,
        url: courseTrailOfficialUrl(trail),
        provider: {
          "@type": "Organization",
          name: "DeepLearning.AI",
          url: "https://www.deeplearning.ai/",
        },
      },
    }),
    createElement(CourseTrailPage, { key: trail.slug, trail, locale, origin, initial }),
  );
}
