import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createElement } from "react";
import { AgentEvaluationPractice } from "@/components/learning/agent-evaluation-practice";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { agentEvaluationPracticeHref } from "@/modules/learning/course-links";

const title = "Agent Evaluation Practice";
const description =
  "Identify the first failure in four fictional agent traces. Practice checking tool choice, arguments, and whether final answers match the trace.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: publicSiteOrigin() + agentEvaluationPracticeHref },
};

export default function AgentEvaluationPage() {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") notFound();
  return createElement(AgentEvaluationPractice);
}
