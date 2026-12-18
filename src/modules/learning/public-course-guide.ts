import "server-only";
import { cache, createElement, Fragment } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CourseGuide } from "@/components/learning/course-guide";
import { learningActivity } from "@/lib/public-discovery";
import { loadCompanyDirectory } from "../jobs/company-directory";
import { publicCatalogContext } from "../jobs/server";
import { publicSiteOrigin } from "../jobs/public-site";
import { publicLearningContext } from "./server";
import { courseOpenings, guideLocales, guidePath, guideSlug, loadGuides } from "./course-guide";
import { guideCopy } from "./course-guide-copy";
import { localizedCourseText } from "./model";

type Props = { params: Promise<{ slug: string; language?: string }> };

// Per-render memoization keeps metadata and content on the same published version.
const courseFor = cache(async (slug: string) => {
  await connection();
  return (await loadGuides(publicLearningContext())).get(slug);
});

async function details({ params }: Props) {
  const { slug, language } = await params;
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true" || !guideSlug.test(slug)) notFound();
  const locale =
    language === undefined
      ? "en"
      : language === "ja"
        ? "ja"
        : language === "zh-tw"
          ? "zh-TW"
          : notFound();
  const course = await courseFor(slug);
  if (!course || !guideLocales(course).includes(locale)) notFound();
  const origin = publicSiteOrigin();
  const canonical = origin + guidePath(slug, locale);
  const languages = Object.fromEntries(
    guideLocales(course).map((l) => [l, origin + guidePath(slug, l)]),
  );
  languages["x-default"] = languages.en;
  const title = course.title + " · " + guideCopy[locale].title;
  const text = localizedCourseText(course, locale);
  const description = text.summary + " " + text.practicePrompt;
  const images = [{ url: languages.en + "share-card/", width: 1200, height: 630, alt: title }];
  const meta = {
    title,
    description,
    alternates: { canonical, languages },
    robots: { index: process.env.VERCEL_ENV !== "preview", follow: true },
    openGraph: {
      type: "website",
      title,
      description,
      url: canonical,
      siteName: "RoleFoundry",
      images,
      locale: locale === "en" ? "en_US" : locale === "ja" ? "ja_JP" : "zh_TW",
    },
    twitter: { card: "summary_large_image", title, description, images },
  } satisfies Metadata;
  return { meta, course, locale, slug, origin } as const;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return (await details(props)).meta;
}

export default async function Guide(props: Props) {
  const { meta, course, locale, slug, origin } = await details(props);
  const directory = await loadCompanyDirectory(publicCatalogContext(), { q: "", limit: 20 }).catch(
    () => null,
  );
  return createElement(
    Fragment,
    null,
    learningActivity(meta, locale, "Portfolio exercise"),
    createElement(CourseGuide, {
      key: course.versionId,
      course,
      initial: locale,
      slug,
      origin,
      openings: courseOpenings(course, directory?.openings ?? []),
      partial: directory?.partial ?? true,
    }),
  );
}
