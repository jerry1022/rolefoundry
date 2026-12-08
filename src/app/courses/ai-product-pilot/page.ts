import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createElement } from "react";
import { AiProductPilot } from "@/components/learning/ai-product-pilot";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { aiProductPilotHref } from "@/modules/learning/course-links";

export const metadata: Metadata = {
  title: "AI Product Pilot Practice",
  description:
    "Compare three fictional pilot designs, choose a release decision, and write an interview brief covering evidence, safeguards, and rollback.",
  alternates: { canonical: publicSiteOrigin() + aiProductPilotHref },
};

export default function AiProductPilotPage() {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") notFound();
  return createElement(AiProductPilot);
}
