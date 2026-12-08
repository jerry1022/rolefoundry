import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createElement } from "react";
import { DataPipelineReplay } from "@/components/learning/data-pipeline-replay";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { dataPipelineReplayHref } from "@/modules/learning/course-links";

export const metadata: Metadata = {
  title: "Data Pipeline Replay Practice",
  description:
    "Compare three load strategies on a fictional order feed, observe duplicate and stale records, and download a runnable SQLite example.",
  alternates: { canonical: publicSiteOrigin() + dataPipelineReplayHref },
};

export default function DataPipelineReplayPage() {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") notFound();
  return createElement(DataPipelineReplay);
}
