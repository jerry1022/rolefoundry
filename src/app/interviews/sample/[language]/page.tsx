import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { notFound } from "next/navigation";
import { InterviewReportSample } from "@/components/interview/report-sample";
import { zhTW } from "@/lib/messages/zh-TW";
import { ja } from "@/lib/messages/ja";
import { sampleText } from "@/components/interview/sample-text";
import { sampleMetadata } from "../sample-metadata";

export const dynamicParams = false;
export function generateStaticParams() {
  return [{ language: "zh-tw" }, { language: "ja" }];
}

type Props = { params: Promise<{ language: string }> };
async function translation({ params }: Props) {
  const { language } = await params;
  const locale = language === "zh-tw" ? "zh-TW" : language === "ja" ? "ja" : notFound();
  const messages = locale === "ja" ? ja : zhTW;
  return { locale, labels: sampleText((key) => messages[key] ?? key) } as const;
}

export async function generateMetadata(props: Props) {
  const { locale, labels } = await translation(props);
  return sampleMetadata(locale, labels);
}

export default async function LocalizedReportSample(props: Props) {
  const initial = await translation(props);
  return (
    <InterviewReportSample origin={publicSiteOrigin()} key={initial.locale} initial={initial} />
  );
}
