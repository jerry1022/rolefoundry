"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import {
  comparisonHref,
  comparisonJob,
  comparisonStudyHref,
  maxComparedRoles,
  sharedRequiredSkills,
} from "@/modules/jobs/comparison";
import { locationMatches } from "@/modules/jobs/location";
import { rankedExampleRoles } from "@/modules/jobs/example-shortlist";
import { workplaces, localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import { searchSkills } from "@/modules/jobs/search-skills";
import { publicRoleRequirementHref } from "@/modules/jobs/requirement-focus";
import { localizedSkillName, type SkillDictionary } from "@/modules/skills/model";
import { headlineEmployerCheck, preferredOpeningSource } from "@/modules/jobs/source-checks";
import { OpeningStatus } from "../jobs/opening-status";
import { GuardedLink } from "../ui/navigation-guard";
import { RelatedCatalogControls, useRelatedCatalog, type RelatedCatalog } from "./related-catalog";
import styles from "./resume-examples.module.css";

export function RelatedJobResults({
  catalog,
  page,
  originId,
  dictionary,
  skills,
  review,
  empty,
  heading: Heading,
}: RelatedCatalog & {
  originId?: string | null;
  dictionary: SkillDictionary;
  skills: ReadonlySet<string>;
  empty: string;
  review?: (job: PublishedJob) => ReactNode;
  heading: "h2" | "h3";
}) {
  const { t, locale } = useI18n();
  const scan = useRelatedCatalog({ catalog, page });
  const [initialTime] = useState(() => Date.now());
  const asOf = scan.sample?.asOf ?? initialTime;
  const jobs = scan.sample?.jobs ?? page.data;
  const [offset, setOffset] = useState(0);
  useEffect(() => setOffset(0), [jobs, skills]);
  const [location, setLocation] = useState("");
  const [workplace, setWorkplace] = useState("");
  const [visited, setVisited] = useState(new Set<string>());
  const [skipped, setSkipped] = useState(new Set<string>());
  const [checks, setChecks] = useState(new Map<string, "pending" | "listed" | "not-listed">());
  const restore = useRef<HTMLButtonElement>(null);
  const headings = useRef(new Map<string, HTMLElement>());
  const filtered = Boolean(location.trim() || workplace);
  const { total, ranked } = useMemo(() => {
    const { eligible, total } = searchSkills(
      originId ? jobs.filter((job) => job.id !== originId) : jobs,
      asOf,
    );
    return { total, ranked: rankedExampleRoles(eligible, skills, asOf) };
  }, [skills, jobs, asOf, originId]);
  const matching = ranked.filter(
    ({ job }) =>
      (!workplace || job.workplace === workplace) &&
      (!location.trim() || locationMatches(job.location ?? "", location)),
  );
  const available = matching.filter(({ job }) => !skipped.has(job.versionId));
  const start = Math.min(
    offset,
    Math.floor(Math.max(0, available.length - 1) / maxComparedRoles) * maxComparedRoles,
  );
  const roles = available.slice(start, start + maxComparedRoles);
  const comparable = roles.filter(({ job }) => checks.get(job.versionId) !== "not-listed");
  const ids = comparable.map(({ job }) => job.id);
  // Match the study page exactly. Its URL includes public role IDs only, never the visitor's terms.
  const shared =
    ids.length > 1
      ? sharedRequiredSkills(
          comparable.map(({ job }) => ({
            id: job.id,
            state: "available",
            job: comparisonJob(job),
          })),
        ).skills
      : [];
  function focusResult(position: number) {
    requestAnimationFrame(() => {
      const visible = [...headings.current.values()]
        .filter((element) => !element.closest("[hidden]"))
        .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      const target = visible[Math.min(position, visible.length - 1)] ?? restore.current;
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "nearest" });
    });
  }
  const browse = (
    <GuardedLink
      className={`text-link ${styles.practice}`}
      href="/jobs/"
      prefetch={false}
      target="_blank"
      rel="noopener noreferrer"
    >
      {t("Search jobs")} <span className="sr-only">{t("Opens in a new tab")}</span>
    </GuardedLink>
  );
  if (!skills.size)
    return (
      <>
        <p role="status">{empty}</p>
        {browse}
      </>
    );
  const names = new Map(
    dictionary.skills.map((skill) => [skill.id, localizedSkillName(skill, locale)]),
  );
  return (
    <>
      {(ranked.length > 0 || filtered) && (
        <details className={styles.filters}>
          <summary>{t("Filter by location or workplace")}</summary>
          <div>
            <label>
              {t("Location")}
              <input
                type="search"
                className="text-input"
                autoComplete="off"
                spellCheck={false}
                maxLength={200}
                placeholder={t("Taipei")}
                value={location}
                onChange={(event) => setLocation(event.currentTarget.value)}
              />
            </label>
            <label>
              {t("Workplace")}
              <select
                className="text-input"
                value={workplace}
                onChange={(event) => setWorkplace(event.currentTarget.value)}
              >
                <option value="">{t("Any workplace")}</option>
                {workplaces.map((value) => (
                  <option key={value} value={value}>
                    {t(value)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="muted">
            {t(
              "Use a location named in the posting. Remote jobs can still have location restrictions.",
            )}
          </p>
        </details>
      )}
      {filtered && (
        <div className={styles.active}>
          <span>{[location.trim(), workplace && t(workplace)].filter(Boolean).join(" · ")}</span>
          <button
            type="button"
            className="text-link"
            onClick={() => {
              setOffset(0);
              setLocation("");
              setWorkplace("");
            }}
          >
            {t("Reset filters")}
          </button>
        </div>
      )}
      <p role="status">
        {roles.length
          ? t("Roles to review · {count}", { count: roles.length })
          : matching.length
            ? t("You skipped all matching suggestions. Restore them to review again.")
            : filtered
              ? t("No matching roles with these filters. Try a different location or workplace.")
              : empty}
      </p>
      <p className="muted">
        {t(
          "Compared {count} public roles. Shared required skills determine the order. Check the full requirements and current availability.",
          { count: total },
        )}
      </p>
      <RelatedCatalogControls scan={scan} />
      {available.length > maxComparedRoles && (
        <div className={styles.pages}>
          <button
            type="button"
            className="text-link"
            disabled={start === 0}
            onClick={() => {
              setOffset(start - maxComparedRoles);
              focusResult(0);
            }}
          >
            {t("Previous matches")}
          </button>
          <span aria-live="polite">
            {t("Matches {from}–{to} of {count}", {
              from: start + 1,
              to: start + roles.length,
              count: available.length,
            })}
          </span>
          <button
            type="button"
            className="text-link"
            disabled={start + roles.length >= available.length}
            onClick={() => {
              setOffset(start + maxComparedRoles);
              focusResult(0);
            }}
          >
            {t("Next matches")}
          </button>
        </div>
      )}
      {skipped.size > 0 && (
        <button
          ref={restore}
          type="button"
          className="text-link"
          onClick={() => {
            setOffset(0);
            setSkipped(new Set());
            focusResult(0);
          }}
        >
          {t("Restore skipped suggestions · {count}", { count: skipped.size })}
        </button>
      )}
      {/* Keep checked cards and opened reviews mounted as filters or skips change. */}
      {ranked.map((item) => {
        const { job, matches, exampleIndex } = item;
        const viewed = visited.has(job.versionId);
        const check = checks.get(job.versionId);
        const position = roles.indexOf(item);
        if (position < 0 && !viewed && !check) return null;
        const content = localizedJobText(job, locale);
        const employerCheck = headlineEmployerCheck(job.sources);
        return (
          <article key={job.versionId} className={styles.match} hidden={position < 0}>
            <Heading
              lang={content.lang}
              tabIndex={-1}
              ref={(element) => {
                if (element) headings.current.set(job.versionId, element);
                else headings.current.delete(job.versionId);
              }}
            >
              {content.title}
            </Heading>
            <p>
              {job.company} · {job.location || t("Location not specified")} ·{" "}
              {job.workplace ? t(job.workplace) : t("Workplace not specified")}
            </p>
            <strong>
              {t("Shared skill terms · {skills}", {
                skills: matches.map((id) => names.get(id) ?? id).join(" · "),
              })}
            </strong>
            {item.remaining.length > 0 && (
              <p>
                {t("Other required tags")} ·{" "}
                {item.remaining.map((id) => names.get(id) ?? id).join(" · ")}
              </p>
            )}
            {item.untagged.length > 0 && (
              <p>
                {t("Other mandatory requirements without skill tags · {count}", {
                  count: item.untagged.length,
                })}
              </p>
            )}
            <blockquote lang="en">{job.requirements[exampleIndex].text}</blockquote>
            <div className={styles.active}>
              <GuardedLink
                className="text-link"
                href={publicRoleRequirementHref(job, exampleIndex)}
                target="_blank"
                rel="noopener noreferrer"
                prefetch={false}
              >
                {t("Review public role")} <span className="sr-only">{t("Opens in a new tab")}</span>
              </GuardedLink>
              <button
                type="button"
                className="text-link"
                onClick={() => {
                  setSkipped(new Set(skipped).add(job.versionId));
                  focusResult(position);
                }}
              >
                {t("Skip this suggestion")}
                <span className="sr-only">
                  {" "}
                  · {job.company} · {content.title}
                </span>
              </button>
            </div>
            {!check && !employerCheck && (
              <small className="muted">
                {item.recent
                  ? t("Source verified in the past 7 days")
                  : t("No recent verification")}
              </small>
            )}
            <OpeningStatus
              job={job}
              sourceId={preferredOpeningSource(job.sources, asOf).id}
              initialCheck={!check ? employerCheck : undefined}
              onObservation={(result) => {
                // An error or inconclusive retry must not undo an earlier negative check.
                setChecks((current) => {
                  const status = result?.status;
                  const previous = current.get(job.versionId);
                  const next =
                    status === "listed" || status === "not-listed"
                      ? status
                      : (previous ?? "pending");
                  return previous === next ? current : new Map(current).set(job.versionId, next);
                });
              }}
            />
            {check === "not-listed" && (
              <p className="muted">
                {t("Excluded from comparison until the employer lists this role again.")}
              </p>
            )}
            {review && (
              <details
                onToggle={(event) => {
                  if (event.currentTarget.open && !viewed)
                    setVisited((current) => new Set([...current, job.versionId]));
                }}
              >
                <summary>{t("Pair my examples with this role")}</summary>
                {viewed && review(job)}
              </details>
            )}
          </article>
        );
      })}
      <div className="button-row">
        {comparable.length >= 2 && (
          <GuardedLink
            className={`text-link ${styles.practice}`}
            href={comparisonHref(ids)}
            prefetch={false}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("Compare these roles")} <span className="sr-only">{t("Opens in a new tab")}</span>
          </GuardedLink>
        )}
        {shared.length > 0 && (
          <GuardedLink
            className={`text-link ${styles.practice}`}
            href={comparisonStudyHref(ids)}
            prefetch={false}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("Practice shared skills · {skills}", {
              skills: shared.map(({ skill }) => names.get(skill) ?? skill).join(" · "),
            })}
            <span className="sr-only"> {t("Opens in a new tab")}</span>
          </GuardedLink>
        )}
        {browse}
      </div>
    </>
  );
}
