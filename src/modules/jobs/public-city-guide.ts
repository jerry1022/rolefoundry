import "server-only";
import { cache, createElement } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { CityGuide } from "@/components/jobs/city-guide";
import { loadGuides, guideLocales, courseSlug } from "../learning/course-guide";
import { companyCourseChoices } from "../learning/company-courses";
import { courseLessons } from "../learning/course-lessons";
import { catalogCourseHref } from "../learning/course-referral";
import { publicLearningContext } from "../learning/server";
import {
  cityGuideHref,
  cityLanguages,
  cityOpenings,
  cityQuery,
  employerCount,
  jobCities,
  type JobCity,
} from "./city-guide";
import { cityCopy } from "./city-copy";
import { companySkills, loadCompanyDirectory } from "./company-directory";
import { publicSiteOrigin } from "./public-site";
import { publicCatalogContext } from "./server";

type Props = { params: Promise<{ city: string; language?: string }> };

const directoryFor = cache(async (city: JobCity) => {
  await connection();
  return loadCompanyDirectory(publicCatalogContext(), cityQuery(city)).catch(() => null);
});

async function details({ params }: Props) {
  const { city: slug, language } = await params;
  const city = jobCities.find((c) => c === slug);
  const locale = cityLanguages.find((l) =>
    l === "en" ? language === undefined : language === l.toLowerCase(),
  );
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true" || !city || !locale) notFound();
  const directory = await directoryFor(city);
  const openings = cityOpenings(city, directory?.openings ?? []);
  const origin = publicSiteOrigin();
  return { city, locale, directory, openings, origin };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { city, locale, origin, directory, openings } = await details(props);
  const canonical = origin + cityGuideHref(city, locale);
  const languages = Object.fromEntries(
    cityLanguages.map((l) => [l, origin + cityGuideHref(city, l)]),
  );
  languages["x-default"] = languages.en;
  const { title, description } = cityCopy(city, locale);
  const images = [{ url: languages.en + "share-card/", width: 1200, height: 630, alt: title }];
  return {
    title,
    description,
    alternates: { canonical, languages },
    robots: {
      index:
        !!directory &&
        !directory.partial &&
        employerCount(openings) >= 2 &&
        process.env.VERCEL_ENV !== "preview",
      follow: true,
    },
    openGraph: {
      title,
      description,
      images,
      url: canonical,
      type: "website",
      siteName: "RoleFoundry",
      locale: locale === "en" ? "en_US" : locale === "ja" ? "ja_JP" : "zh_TW",
    },
    twitter: { title, description, images, card: "summary_large_image" },
  };
}

export default async function PublicCityGuide(props: Props) {
  const { city, locale, directory, openings, origin } = await details(props);
  const skills = companySkills(openings);
  const guides = skills.length ? await loadGuides(publicLearningContext()).catch(() => null) : null;
  const courses = Array.from(guides?.values() ?? []);
  const lessons = skills.flatMap(({ skill, examples }) => {
    const sample = examples.values().next().value;
    if (!sample) return [];
    const best = companyCourseChoices(courses, skill, sample.role.required)[0];
    if (!best) return [];
    const { course, lesson } = best;
    const slug = courseSlug(course);
    if (!slug) return [];
    const unit = lesson ? courseLessons[lesson] : null;
    return [
      {
        skill,
        title: course.title,
        href: catalogCourseHref(course, "city_jobs"),
        slug,
        languages: guideLocales(course),
        unit: unit ? { title: unit.title, minutes: unit.minutes } : null,
      },
    ];
  });
  return createElement(CityGuide, {
    key: city + locale,
    initial: locale,
    city,
    origin,
    openings: openings.map(
      ({ id, versionId, company, title, translatedTitle, location, required, employerCheck }) => ({
        id,
        versionId,
        company,
        title,
        translatedTitle,
        location,
        required,
        employerCheck,
      }),
    ),
    tags: skills.map(({ skill, en, zh, count }) => ({ skill, en, zh, count })),
    lessons,
    partial: !!directory?.partial,
    unavailable: !directory,
  });
}
