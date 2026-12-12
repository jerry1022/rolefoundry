"use client";

import { useMemo } from "react";
import { useI18n } from "@/lib/i18n";
import type { PublishedJob } from "@/modules/jobs/model";
import { comparisonJob, sharedRequiredSkills } from "@/modules/jobs/comparison";
import { searchSkills } from "@/modules/jobs/search-skills";
import type { BrowserRole } from "./browser-roles";
import { ComparisonLearning } from "./comparison-learning";
import "./role-comparison.css";

export function BrowserRoleStudy({
  roles,
  sample,
  individual,
  missing,
}: {
  roles: BrowserRole[];
  sample: PublishedJob[];
  individual: Record<string, PublishedJob>;
  missing: ReadonlySet<string>;
}) {
  const { t } = useI18n();
  const { skills, eligible } = useMemo(() => {
    const matches = roles.flatMap((row) => {
      const job = sample.find(({ id }) => id === row.id) ?? individual[row.id];
      return job?.versionId === row.versionId && !missing.has(job.versionId) ? [job] : [];
    });
    const active = searchSkills(matches, Date.now()).eligible;
    return sharedRequiredSkills(
      active.map((job) => ({ id: job.id, state: "available", job: comparisonJob(job) })),
    );
  }, [individual, missing, roles, sample]);
  if (eligible < 2) return null;
  // Remount when the selected skills change so old suggestions cannot leak across lists.
  return (
    <ComparisonLearning
      key={skills.map((row) => row.skill).join(",")}
      skills={skills}
      eligible={eligible}
      savedTotal={roles.length}
    />
  );
}
