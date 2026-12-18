import { guideLocale } from "@/modules/jobs/guide-comparison";
import { skillIdSchema } from "@/modules/skills/model";
import { createElement } from "react";
import { notFound } from "next/navigation";
import { publicCatalogContext } from "@/modules/jobs/server";
import { ApplicationError } from "@/modules/platform/errors";
import { comparisonIds, comparisonJob, type ComparisonEntry } from "@/modules/jobs/comparison";
import { RoleComparison } from "@/components/jobs/role-comparison";
export const metadata = {
  title: "Compare published roles",
  robots: { index: false, follow: true },
};
export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") notFound();
  const { jobs, study, skill, lang } = await searchParams;
  const focus = skillIdSchema.safeParse(skill);
  const ids = comparisonIds(jobs);
  if (!ids) return createElement(RoleComparison, { entries: null });
  const catalog = publicCatalogContext();
  const now = Date.now();
  const entries: ComparisonEntry[] = await Promise.all(
    ids.map(async (id): Promise<ComparisonEntry> => {
      try {
        const job = await catalog.find(id);
        if (job.expiresAt && Date.parse(job.expiresAt) <= now) return { id, state: "unavailable" };
        return { id, state: "available", job: comparisonJob(job, now) };
      } catch (error) {
        return {
          id,
          state:
            error instanceof ApplicationError && error.code === "RF_NOT_FOUND"
              ? "unavailable"
              : "error",
        };
      }
    }),
  );
  return createElement(RoleComparison, {
    key: entries
      .map((entry) => (entry.state === "available" ? entry.job.versionId : entry.id))
      .join(","),
    entries,
    initial: guideLocale(lang),
    openStudy: study === "1",
    focus: study === "1" && focus.success ? focus.data : undefined,
  });
}
