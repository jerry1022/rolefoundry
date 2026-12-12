"use client";

import { useI18n } from "@/lib/i18n";
import { downloadFile } from "@/lib/download-file";
import { roleRequirementExercise } from "@/lib/requirement-workshops";
import type { PublishedJob } from "@/modules/jobs/model";
import {
  publicRoleRequirementHref,
  requirementPracticeHref,
} from "@/modules/jobs/requirement-focus";
import { skillCoursesHref } from "@/modules/learning/course-links";
import styles from "./resume-examples.module.css";

export function RemainingPractice({
  job,
  positions,
  focus,
}: {
  job: PublishedJob;
  positions: number[];
  focus: (position: number) => void;
}) {
  const { t } = useI18n();
  if (!positions.length || !job.sources.length || job.sources.some((source) => source.isDemo))
    return null;
  const required = positions.filter((index) => job.requirements[index]?.priority === "mandatory");
  const preferred = positions.filter((index) => job.requirements[index]?.priority === "preferred");
  const remaining = [...required, ...preferred];
  if (!remaining.length) return null;

  // Only read from the public posting. No input lines, guesses or selected examples.
  function download() {
    const link = (path: string) =>
      new URL((process.env.NEXT_PUBLIC_BASE_PATH || "") + path, window.location.origin).href;
    const lines = [
      t("Practice list for unpaired requirements"),
      job.company + " · " + job.title,
      t("Use these prompts to prepare an example or a question for the employer."),
      "",
    ];
    for (const index of remaining) {
      const item = job.requirements[index];
      const exercise = roleRequirementExercise(job, index);
      lines.push(
        "☐ " +
          (item.priority === "mandatory" ? t("Mandatory") : t("Preferred")) +
          " · " +
          item.text,
        link(publicRoleRequirementHref(job, index)),
        (exercise ? t(exercise.label) : t("Practice this requirement")) +
          " · " +
          link(exercise?.href ?? requirementPracticeHref(job, index)),
      );
      for (const skill of new Set(item.skills)) {
        lines.push(t("Course resources") + " · " + link(skillCoursesHref(skill, job.location)));
      }
      lines.push("");
    }
    downloadFile(
      "rolefoundry-requirement-practice.txt",
      lines.join("\n"),
      "text/plain;charset=utf-8",
    );
  }

  return (
    <div className={styles.remaining}>
      <p>
        {t("Still to pair · {required} mandatory · {preferred} preferred", {
          required: required.length,
          preferred: preferred.length,
        })}
      </p>
      <button type="button" className="text-link" onClick={() => focus(remaining[0])}>
        {t("Go to the next unpaired requirement")}
      </button>
      <button type="button" className="text-link" onClick={download}>
        {t("Download practice list (TXT)")}
      </button>
      <p className="muted">
        {t(
          "The practice list includes public requirements and exercise links. Your examples stay out of this file.",
        )}
      </p>
    </div>
  );
}
