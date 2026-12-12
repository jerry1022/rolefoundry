import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createElement } from "react";
import { RecommendationPractice } from "@/components/learning/recommendation-practice";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { recommendationPracticeHref } from "@/modules/learning/course-links";

export const metadata: Metadata = {
  title: "Recommendation System Practice",
  description:
    "Compare two music recommenders on fictional data, check new listeners separately, and rehearse your release decision.",
  alternates: { canonical: publicSiteOrigin() + recommendationPracticeHref },
};

export default function RecommendationPage() {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") notFound();
  return createElement(RecommendationPractice);
}
