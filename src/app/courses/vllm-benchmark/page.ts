import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createElement } from "react";
import { VllmBenchmarkPractice } from "@/components/learning/vllm-benchmark-practice";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { vllmBenchmarkPracticeHref } from "@/modules/learning/course-links";

export const metadata: Metadata = {
  title: "LLM Inference Benchmark Practice",
  description:
    "Compare three fictional serving configurations by first-token latency, throughput and quality, and prepare a benchmark plan for an AI platform interview.",
  alternates: { canonical: publicSiteOrigin() + vllmBenchmarkPracticeHref },
};

export default function VllmBenchmarkPage() {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") notFound();
  return createElement(VllmBenchmarkPractice);
}
