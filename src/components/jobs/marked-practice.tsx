"use client";

import { useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { ComparisonJob } from "@/modules/jobs/comparison";
import { publicRoleRequirementHref } from "@/modules/jobs/requirement-focus";
import { createCourseClient } from "@/modules/learning/adapters/http-client";
import { practiceRequirement } from "@/modules/learning/role-course-picker";
import { RequirementOptions } from "../learning/role-course-picker";
import styles from "../learning/role-course-picker.module.css";

const catalog = createCourseClient();

export default function MarkedPractice({
  jobs,
  marks,
}: {
  jobs: ComparisonJob[];
  marks: Set<string>;
}) {
  const { t } = useI18n();
  const [selected, setSelected] = useState("");
  const rows = jobs.flatMap((job) =>
    job.requirements.flatMap(({ items }) =>
      items.flatMap((item) => {
        const href = publicRoleRequirementHref(job, item.index);
        return marks.has(href) ? [{ job, item, href }] : [];
      }),
    ),
  );
  const current = rows.find(({ href }) => href === selected) ?? rows[0];
  const item = current?.item;
  const target = useMemo(() => item && practiceRequirement(item, item.index), [item]);
  if (!target || !current) return null;
  return (
    <div className={styles.picker}>
      <label>
        {t("Choose a marked requirement")}
        <select
          className="text-input"
          value={current.href}
          onChange={(event) => setSelected(event.target.value)}
        >
          {rows.map(({ job, item, href }, i) => (
            <option key={href} value={href}>
              {i + 1} · {job.company} · {item.text}
            </option>
          ))}
        </select>
      </label>
      <h2>
        {current.job.company} · {current.job.title}
      </h2>
      <span>{item.priority === "mandatory" ? t("Mandatory") : t("Preferred")}</span>
      <blockquote>{item.text}</blockquote>
      <RequirementOptions
        key={current.href}
        job={current.job}
        target={target}
        catalog={catalog}
        newTab
      />
    </div>
  );
}
