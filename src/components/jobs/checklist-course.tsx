"use client";
import { useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { PublishedJob } from "@/modules/jobs/model";
import { createCourseClient } from "@/modules/learning/adapters/http-client";
import { practiceRequirement } from "@/modules/learning/role-course-picker";
import { RequirementOptions } from "../learning/role-course-picker";
import styles from "./opening-picker.module.css";

const catalog = createCourseClient();

export default function ChecklistCourse({
  job,
  indices,
}: {
  job: PublishedJob;
  indices: number[];
}) {
  const { t } = useI18n();
  const [index, setIndex] = useState(indices[0]);
  const requirement = job.requirements[index];
  const target = useMemo(() => practiceRequirement(requirement, index), [requirement, index]);
  return (
    <div className={styles.picker}>
      {indices.length > 1 && (
        <label>
          {t("Choose a requirement to practice")}
          <select
            value={index}
            className="text-input"
            onChange={(event) => setIndex(Number(event.target.value))}
          >
            {indices.map((i) => {
              const row = job.requirements[i];
              return (
                <option key={i} value={i}>
                  {i + 1} · {row.priority === "mandatory" ? t("Mandatory") : t("Preferred")} ·{" "}
                  {row.text}
                </option>
              );
            })}
          </select>
        </label>
      )}
      {index !== indices[0] && <blockquote lang="en">{requirement.text}</blockquote>}
      <RequirementOptions
        key={index}
        job={job}
        target={target}
        catalog={catalog}
        newTab
        fromChecklist
      />
    </div>
  );
}
