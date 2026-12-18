import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BriefcaseBusiness, MessagesSquare, FileCheck2 } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { sampleHref } from "@/modules/interview/sample-href";
import styles from "./workspace-preview.module.css";

export function WorkspacePreview() {
  const { t, locale } = useI18n();
  const [index, select] = useState(0);
  const goals = [
    {
      name: t("Practice an interview"),
      icon: MessagesSquare,
      guest: t("Inspect a sample report and find the citation that got worse after reranking."),
      member: t(
        "Save a five-question interview, return to your answers and review AI feedback when available.",
      ),
      action: t("Try the sample interview challenge"),
      href: sampleHref(locale) + "#sample-review",
    },
    {
      name: t("Find openings"),
      icon: BriefcaseBusiness,
      guest: t("Search current listings and read the original requirements before applying."),
      member: t("Save roles and set up a personal job radar with your own filters."),
      action: t("Explore published jobs"),
      href: "/jobs/",
    },
    {
      name: t("Prepare to apply"),
      icon: FileCheck2,
      guest: t("Paste a job description to check a cover letter and practice matching questions."),
      member: t("Link a confirmed resume, save your preparation and track follow-ups."),
      action: t("Try a private preparation draft"),
      href: "/prepare/",
    },
  ];
  const goal = goals[index];
  return (
    <section
      id="workspace-preview"
      tabIndex={-1}
      className={styles.preview}
      aria-labelledby="workspace-preview-title"
    >
      <h2 id="workspace-preview-title">{t("What would you like to do first?")}</h2>
      <div role="group" aria-labelledby="workspace-preview-title" className={styles.options}>
        {goals.map(({ icon: Icon, name }, i) => (
          <button type="button" key={i} aria-pressed={i === index} onClick={() => select(i)}>
            <Icon size={17} aria-hidden="true" />
            {name}
          </button>
        ))}
      </div>
      <div className={styles.paths} aria-live="polite">
        <div>
          <h3>{t("Try now without signing in")}</h3>
          <p>{goal.guest}</p>
          <Link
            prefetch={false}
            className="text-link"
            href={goal.href}
            target="_blank"
            rel="noopener noreferrer"
          >
            {goal.action}
            <ArrowUpRight size={16} aria-hidden="true" />
            <span className="sr-only">{t("Opens in a new tab")}</span>
          </Link>
        </div>
        <div>
          <h3>{t("With an invitation")}</h3>
          <p>{goal.member}</p>
        </div>
      </div>
      <p className="muted">
        {t(
          "Requesting access is free. AI feedback requires consent and uses a weekly allowance. Extra report credits are optional where available.",
        )}
      </p>
    </section>
  );
}
