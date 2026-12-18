import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { InterviewReportSample } from "@/components/interview/report-sample";
import { sampleText } from "@/components/interview/sample-text";
import { sampleMetadata } from "./sample-metadata";

export const metadata = sampleMetadata(
  "en",
  sampleText((key) => key),
);

export default function SamplePage() {
  return <InterviewReportSample origin={publicSiteOrigin()} />;
}
