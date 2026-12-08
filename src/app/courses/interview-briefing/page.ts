import type { Metadata } from "next";
import { createElement } from "react";
import { InterviewBriefings } from "@/components/learning/interview-briefings";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { interviewBriefingHref } from "@/modules/learning/course-links";

export const metadata: Metadata = {
  title: "AI Interview Briefings",
  description: "Read DeepLearning.AI articles and rehearse an engineering release decision.",
  alternates: { canonical: publicSiteOrigin() + interviewBriefingHref },
};

export default function InterviewBriefingPage() {
  return createElement(InterviewBriefings);
}
