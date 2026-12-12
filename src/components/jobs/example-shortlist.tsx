"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { comparisonHref } from "@/modules/jobs/comparison";
import { exampleShortlist } from "@/modules/jobs/example-shortlist";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import { publicRoleRequirementHref } from "@/modules/jobs/requirement-focus";
import type { searchSkills } from "@/modules/jobs/search-skills";
import { labelsForLocale, skillLabel } from "@/modules/skills/model";
import styles from "./example-shortlist.module.css";

const linkProps = { target: "_blank", rel: "noopener noreferrer", prefetch: false } as const;

export function ExampleShortlist({
  summary,
  asOf,
  initialOpen,
}: {
  summary: ReturnType<typeof searchSkills>;
  asOf: number;
  initialOpen: boolean;
}) {
  const { t, locale } = useI18n();
  const [show, setShow] = useState(initialOpen);
  const [selected, setSelected] = useState(new Set<string>());
  const [skipped, setSkipped] = useState(new Set<string>());
  const suggestions = useRef<HTMLDivElement>(null);
  const restore = useRef<HTMLButtonElement>(null);
  const matches = exampleShortlist(
    summary.eligible.filter((job) => !skipped.has(job.versionId)),
    selected,
    asOf,
  );
  function focusSuggestion(position: number) {
    requestAnimationFrame(() => {
      const links = suggestions.current?.querySelectorAll<HTMLAnchorElement>("article h4 a");
      const target = links?.length ? links[Math.min(links.length - 1, position)] : restore.current;
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "nearest" });
    });
  }
  const labels = new Map(
    summary.choices.map(({ skill, examples }) => {
      const { job, index } = examples[0];
      const source = job.requirements[index];
      return [
        skill,
        t(
          skillLabel(
            skill,
            labelsForLocale(locale, { en: source.skillLabels, zhTw: source.skillLabelsZhTw }),
          ),
        ),
      ];
    }),
  );
  const list = (skills: string[]) => skills.map((id) => labels.get(id)).join(" · ");
  const tab = <span className="sr-only"> · {t("Opens in a new tab")}</span>;
  return (
    <div className={styles.tool}>
      <button
        type="button"
        className="button secondary"
        aria-expanded={show}
        onClick={() => {
          if (show) {
            setSelected(new Set());
            setSkipped(new Set());
          }
          setShow(!show);
        }}
      >
        {show ? t("Close and clear my selections") : t("Find roles I can discuss")}
      </button>
      {show && (
        <div>
          <fieldset>
            <legend>{t("Which skills can you illustrate with an example?")}</legend>
            <div className={styles.tags}>
              {summary.choices.map(({ skill }) => (
                <label key={skill}>
                  <input
                    type="checkbox"
                    autoComplete="off"
                    checked={selected.has(skill)}
                    onChange={(e) => {
                      const next = new Set(selected);
                      if (e.target.checked) next.add(skill);
                      else next.delete(skill);
                      if (!next.size) setSkipped(new Set());
                      setSelected(next);
                    }}
                  />
                  {labels.get(skill)}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="muted">
            {t(
              "Selections stay on this page. See up to three roles with the most matching required tags. Recent source checks break ties. Review all requirements before applying.",
            )}
          </p>
          <div role="status" className={styles.status}>
            {selected.size > 0 && t("Roles to review · {count}", { count: matches.length })}
          </div>
          {skipped.size > 0 && (
            <button
              className="text-link"
              type="button"
              ref={restore}
              onClick={() => {
                setSkipped(new Set());
                focusSuggestion(0);
              }}
            >
              {t("Restore skipped suggestions · {count}", { count: skipped.size })}
            </button>
          )}
          <div className={styles.results} ref={suggestions}>
            {matches.map(
              (
                { job, matches: covered, remaining, untagged, exampleIndex, reviewIndex, recent },
                position,
              ) => {
                const text = localizedJobText(job, locale);
                return (
                  <article key={job.versionId}>
                    <h4>
                      <Link className="text-link" href={`/roles/${job.id}/`} {...linkProps}>
                        {job.company} · <span lang={text.lang}>{text.title}</span>
                        {tab}
                      </Link>
                    </h4>
                    <p className="muted">
                      {job.location || t("Location not specified")} ·{" "}
                      {recent
                        ? t("Source verified in the past 7 days")
                        : t("No recent verification")}
                    </p>
                    <p>
                      <strong>{t("Examples to prepare")}</strong> · {list(covered)}
                    </p>
                    {!!remaining.length && (
                      <p>
                        <strong>{t("Other required tags")}</strong> · {list(remaining)}
                      </p>
                    )}
                    {untagged.length > 0 && <UntaggedRequirements job={job} indexes={untagged} />}
                    <div className={styles.actions}>
                      <Link
                        className="text-link"
                        href={publicRoleRequirementHref(job, exampleIndex)}
                        {...linkProps}
                      >
                        {t("See the matching requirement")}
                        {tab}
                      </Link>
                      {reviewIndex != null && reviewIndex !== exampleIndex && (
                        <Link
                          className="text-link"
                          href={publicRoleRequirementHref(job, reviewIndex)}
                          {...linkProps}
                        >
                          {t("Check another requirement")}
                          {tab}
                        </Link>
                      )}
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => {
                          setSkipped(new Set(skipped).add(job.versionId));
                          focusSuggestion(position);
                        }}
                      >
                        {t("Skip this suggestion")}
                        <span className="sr-only">
                          {" "}
                          · {job.company} · {text.title}
                        </span>
                      </button>
                    </div>
                  </article>
                );
              },
            )}
          </div>
          {matches.length > 1 && (
            <Link
              className="button secondary"
              {...linkProps}
              href={comparisonHref(matches.map(({ job }) => job.id))}
            >
              {t("Compare these roles")}
              {tab}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

function UntaggedRequirements({ job, indexes }: { job: PublishedJob; indexes: number[] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={styles.review}>
      <button
        type="button"
        className="text-link"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        {t("Mandatory requirements without tags · {count}", { count: indexes.length })}
        <ChevronDown aria-hidden="true" size={16} />
      </button>
      <ol id={id} hidden={!open}>
        {open &&
          indexes.map((index) => (
            <li key={index}>
              <p lang="en">{job.requirements[index].text}</p>
              <Link
                className="text-link"
                href={publicRoleRequirementHref(job, index)}
                {...linkProps}
              >
                {t("View this requirement in the posting")}
                <span className="sr-only">
                  {" "}
                  · {job.requirements[index].text} · {t("Opens in a new tab")}
                </span>
              </Link>
            </li>
          ))}
      </ol>
    </div>
  );
}
