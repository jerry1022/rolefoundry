import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createElement } from "react";
import { PromptBenchmark } from "@/components/learning/prompt-benchmark";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { promptBenchmarkHref } from "@/modules/learning/course-links";

export const metadata: Metadata = {
  title: "Prompt Engineering Interview Practice",
  description:
    "Compare three prompts on ten fictional support tickets. Test your own predictions and explain the trade-off between accuracy and missed blockers.",
  alternates: { canonical: publicSiteOrigin() + promptBenchmarkHref },
};

export default function PromptBenchmarkPage() {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") notFound();
  return createElement(PromptBenchmark);
}
