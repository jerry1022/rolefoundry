import type { Metadata } from "next";
import { InterviewReportSample } from "@/components/interview/report-sample";
import { interviewReportSampleHref } from "@/modules/interview/practice-portfolio";
import { publicSiteOrigin } from "@/modules/jobs/public-site";

export const metadata: Metadata = {
  title: "Sample interview feedback",
  description:
    "See how a fictional AI engineering interview answer becomes evidence-linked feedback and a practical study plan.",
  alternates: { canonical: publicSiteOrigin() + interviewReportSampleHref },
};

export default InterviewReportSample;
