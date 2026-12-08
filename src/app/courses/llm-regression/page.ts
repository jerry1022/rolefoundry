import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createElement } from "react";
import { LlmRegressionPractice } from "@/components/learning/llm-regression-practice";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { llmRegressionPracticeHref } from "@/modules/learning/course-links";

export const metadata: Metadata = {
  title: "LLM Regression Testing Practice",
  description:
    "Compare two versions of a fictional support assistant and document a release decision based on fixed regression checks.",
  alternates: { canonical: publicSiteOrigin() + llmRegressionPracticeHref },
};

export default function LlmRegressionPracticePage() {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") notFound();
  return createElement(LlmRegressionPractice);
}
