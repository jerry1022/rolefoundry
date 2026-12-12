"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { workSampleCopy } from "@/lib/course-work-sample-copy";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import { publicRoleRequirementHref } from "@/modules/jobs/requirement-focus";
import {
  courseWorkSampleRequirementHref,
  type CourseWorkSample,
} from "@/modules/learning/course-work-samples";
import { searchProjects } from "@/modules/learning/search-projects";

export function SearchProjects({ eligible }: { eligible: PublishedJob[] }) {
  const { t, locale } = useI18n();
  const groups = useMemo(() => searchProjects(eligible), [eligible]);
  const [selection, setSelection] = useState<{ project: CourseWorkSample; role?: string }>();
  const group = groups.find(({ id }) => id === selection?.project) ?? groups[0];
  if (!group) return null;
  const { job, index } =
    group.examples.find(({ job }) => job.id === selection?.role) ?? group.examples[0];
  const text = localizedJobText(job, locale);
  const tab = <span className="sr-only"> · {t("Opens in a new tab")}</span>;
  return (
    <section className="catalog-projects" aria-label={t("Projects matched to required experience")}>
      <h3>{t("Projects matched to required experience")}</h3>
      <p className="muted">
        {t(
          "These suggestions use wording in mandatory requirements, including those without skill tags. Review the excerpt before choosing a project.",
        )}
      </p>
      <div className="catalog-project-fields">
        <label>
          {t("Practice project and matching roles")}
          <select
            className="text-input"
            value={group.id}
            onChange={(event) => {
              const next = groups.find((item) => item.id === event.target.value);
              if (next) setSelection({ project: next.id });
            }}
          >
            {groups.map(({ id, examples }) => (
              <option value={id} key={id}>
                {t(workSampleCopy[id].title)} · {examples.length}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("Choose a matching role")}
          <select
            className="text-input"
            value={job.id}
            onChange={(event) => setSelection({ project: group.id, role: event.target.value })}
          >
            {group.examples.map(({ job }) => (
              <option value={job.id} key={job.id}>
                {job.company} · {localizedJobText(job, locale).title}
              </option>
            ))}
          </select>
        </label>
      </div>
      <blockquote>{job.requirements[index].text}</blockquote>
      <div className="catalog-skill-actions">
        <Link
          className="text-link"
          href={courseWorkSampleRequirementHref(group.id, job, index)}
          target="_blank"
          rel="noopener noreferrer"
          prefetch={false}
        >
          {t(workSampleCopy[group.id].title)}
          {tab}
        </Link>
        <Link
          className="text-link"
          href={publicRoleRequirementHref(job, index)}
          target="_blank"
          rel="noopener noreferrer"
          prefetch={false}
        >
          <span>
            <span className="sr-only">{t("View this requirement in the posting")} · </span>
            {job.company} · <span lang={text.lang}>{text.title}</span> ↗
          </span>
          {tab}
        </Link>
      </div>
    </section>
  );
}
