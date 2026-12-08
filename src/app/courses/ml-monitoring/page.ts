import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createElement } from "react";
import { MlMonitoringPractice } from "@/components/learning/ml-monitoring-practice";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { mlMonitoringPracticeHref } from "@/modules/learning/course-links";

export const metadata: Metadata = {
  title: "ML Monitoring Practice",
  description:
    "Use labeled outcomes, a baseline and input drift to decide when to hold or roll back a fictional model rollout.",
  alternates: { canonical: publicSiteOrigin() + mlMonitoringPracticeHref },
};

export default function MlMonitoringPage() {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") notFound();
  return createElement(MlMonitoringPractice);
}
