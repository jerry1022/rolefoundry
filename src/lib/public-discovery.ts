import { createElement } from "react";
import type { Metadata } from "next";
import { publicSiteOrigin } from "../modules/jobs/public-site";
import type { Locale } from "./i18n";

type Tool = "radar" | "prepare" | "warmup";
const toolCopy = {
  radar: {
    title: "Personal job radar",
    description:
      "Set your job preferences and compare AI openings. See which requirements fit and which details you still need to check.",
  },
  prepare: {
    title: "Application preparation",
    description:
      "Compare a job description with your experience, identify missing evidence and prepare examples to discuss in an interview.",
  },
  warmup: {
    title: "Interview warm-up",
    description:
      "Practice explaining your own work, review your evidence and download your next improvement. No account required.",
  },
};

export function publicToolMetadata(tool: Tool): Metadata {
  const copy = toolCopy[tool];
  if (process.env.STATIC_EXPORT === "1") return copy;
  const url = publicSiteOrigin() + "/" + tool + "/";
  return {
    ...copy,
    alternates: { canonical: url },
    openGraph: { ...copy, type: "website", siteName: "RoleFoundry", url },
    twitter: { ...copy, card: "summary" },
    robots: { index: process.env.VERCEL_ENV !== "preview", follow: true },
  };
}

// Only fixed, public page metadata belongs here. Keep private drafts and query parameters out.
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
export function siteIdentity() {
  return jsonLd({ "@type": "WebSite", name: "RoleFoundry", url: publicSiteOrigin() + "/" });
}

type ActivityMeta = {
  title: string;
  description: string;
  alternates: { canonical: string };
  openGraph: { images: { url: string }[] };
};
export function learningActivity(
  meta: ActivityMeta,
  locale: Locale,
  activity: "Interview practice" | "Portfolio exercise",
) {
  return jsonLd({
    "@type": "LearningResource",
    name: meta.title,
    description: meta.description,
    inLanguage: locale,
    url: meta.alternates.canonical,
    image: meta.openGraph.images.map((image) => image.url),
    learningResourceType: activity,
    interactivityType: "active",
    isAccessibleForFree: true,
    isPartOf: { "@type": "WebSite", name: "RoleFoundry", url: publicSiteOrigin() + "/" },
  });
}
