import { rolePracticeHref } from "@/modules/learning/role-practice";
import { labLibraryHref } from "@/modules/learning/lab-quiz";
import { roleFinderHref } from "@/modules/learning/role-finder";
import { challenges, challengeHref } from "@/modules/learning/interview-challenges";
import {
  courseTrailHref,
  courseTrailIndexHref,
  courseTrails,
} from "@/modules/learning/course-trails";
import type { MetadataRoute } from "next";
import { publicCatalogContext } from "@/modules/jobs/server";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { sampleHref } from "@/modules/interview/sample-href";
import { publicRoleSitemap } from "@/modules/jobs/sitemap";
import {
  agentEvaluationPracticeHref,
  aiProductPilotHref,
  promptBenchmarkHref,
  dataPipelineReplayHref,
  interviewBriefingHref,
  llmRegressionPracticeHref,
  mlMonitoringPracticeHref,
  recommendationPracticeHref,
  vllmBenchmarkPracticeHref,
  sqlJoinPracticeHref,
} from "@/modules/learning/course-links";
import { ragPortfolioPathHref } from "@/modules/learning/rag-portfolio-path";
import {
  courseWorkSampleIds,
  courseWorkSamplePageHref,
} from "@/modules/learning/course-work-samples";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const catalog =
    process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" ? publicCatalogContext() : null;
  const origin = publicSiteOrigin();
  const entries = await publicRoleSitemap(catalog, origin);
  entries.push(
    ...(["en", "zh-TW", "ja"] as const).map((locale) => ({ url: origin + sampleHref(locale) })),
    { url: origin + "/follow-up/" },
  );
  if (catalog) {
    entries.push(
      { url: origin + "/jobs/companies/" },
      ...(["en", "zh-TW", "ja"] as const).map((locale) => ({
        url: origin + roleFinderHref(locale),
      })),
      ...(["en", "zh-TW", "ja"] as const).map((locale) => ({
        url: origin + rolePracticeHref(locale),
      })),
      ...(["en", "zh-TW", "ja"] as const).map((locale) => ({
        url: origin + labLibraryHref(locale),
      })),
      ...challenges.flatMap((item) =>
        (["en", "zh-TW", "ja"] as const).map((locale) => ({
          url: origin + challengeHref(item, locale),
        })),
      ),
      { url: origin + ragPortfolioPathHref },
      { url: origin + interviewBriefingHref },
      { url: origin + agentEvaluationPracticeHref },
      { url: origin + sqlJoinPracticeHref },
      { url: origin + aiProductPilotHref },
      { url: origin + promptBenchmarkHref },
      { url: origin + mlMonitoringPracticeHref },
      { url: origin + recommendationPracticeHref },
      { url: origin + dataPipelineReplayHref },
      { url: origin + llmRegressionPracticeHref },
      { url: origin + vllmBenchmarkPracticeHref },
      ...courseWorkSampleIds.map((id) => ({ url: origin + courseWorkSamplePageHref(id) })),
      ...(["en", "zh-TW", "ja"] as const).map((locale) => ({
        url: origin + courseTrailIndexHref(locale),
      })),
      ...courseTrails.flatMap((trail) =>
        (["en", "zh-TW", "ja"] as const).map((locale) => ({
          url: origin + courseTrailHref(trail, locale),
        })),
      ),
    );
  }
  return entries;
}
