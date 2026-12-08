import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createElement } from "react";
import { SqlJoinPractice } from "@/components/learning/sql-join-practice";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { sqlJoinPracticeHref } from "@/modules/learning/course-links";

export const metadata: Metadata = {
  title: "SQL Join Validation Practice",
  description:
    "Audit a fictional taxi pickup join in DuckDB. Check row counts, unmatched keys, unknown labels, and duplicate lookup rows before building a Data Analyst portfolio report.",
  alternates: { canonical: publicSiteOrigin() + sqlJoinPracticeHref },
};

export default function SqlJoinPracticePage() {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") notFound();
  return createElement(SqlJoinPractice);
}
