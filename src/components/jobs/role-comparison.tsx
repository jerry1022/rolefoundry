"use client";
import Link from "next/link";
import { CircleCheck, CircleHelp, CircleMinus, SearchCheck } from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useI18n, type Locale } from "@/lib/i18n";
import { downloadFile } from "@/lib/download-file";
import {
  publicRoleRequirementHref,
  requirementPracticeHref,
} from "@/modules/jobs/requirement-focus";
import { PageHeading } from "../ui/page-heading";
import { levelLabels } from "./job-card";
import { applicationTopics, type ApplicationTopic } from "@/modules/jobs/application-topics";
import { ApplicationMentions, applicationTopicLabels } from "./application-mentions";
import { OpeningStatus } from "./opening-status";
import { employerStatusLabel } from "./employer-status-label";
import { useOpeningChecks } from "./use-opening-checks";
import { EmployerCheckStatus } from "./employer-check-status";
import { ComparisonLearning } from "./comparison-learning";
import { ComparisonReply } from "./comparison-reply";
import { ComparisonTracking } from "./comparison-tracking";
import {
  comparisonHref,
  sharedRequiredSkills,
  type ComparisonEntry,
  type ComparisonJob,
} from "@/modules/jobs/comparison";
import "./role-comparison.css";
import { useDetailsOpen } from "./use-details-open";

const ReviewPractice = lazy(() => import("./marked-practice"));

function MarkedPractice({ jobs, marks }: { jobs: ComparisonJob[]; marks: Set<string> }) {
  const { t } = useI18n();
  const { details, open, setOpen } = useDetailsOpen();
  return (
    <details ref={details} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{t("Practice a marked requirement")}</summary>
      {open && (
        <Suspense fallback={<p role="status">{t("Loading public requirements…")}</p>}>
          <ReviewPractice jobs={jobs} marks={marks} />
        </Suspense>
      )}
    </details>
  );
}

function topicRows(job: ComparisonJob) {
  if (!job.sources.some((source) => !source.isDemo)) return [];
  return job.requirements.flatMap(({ items }) =>
    items.flatMap(({ index, priority, text }) => {
      const topics = applicationTopics(text);
      return topics.length ? [{ index, priority, text, topics }] : [];
    }),
  );
}

function CompareCondition({
  entries,
  facts,
  notListed,
}: {
  entries: ComparisonEntry[];
  facts: (job: ComparisonJob) => string[][];
  notListed: (job: ComparisonJob) => boolean;
}) {
  const { t } = useI18n();
  const { details, open, setOpen } = useDetailsOpen();
  const [field, setField] = useState("0");
  // Only inspect public requirements when the visitor opens this panel.
  const byRole = useMemo(() => {
    const rows = new Map<string, ReturnType<typeof topicRows>>();
    if (open) {
      for (const entry of entries)
        if (entry.state === "available") rows.set(entry.id, topicRows(entry.job));
    }
    return rows;
  }, [entries, open]);
  const topics = (Object.keys(applicationTopicLabels) as ApplicationTopic[]).filter((topic) =>
    Array.from(byRole.values()).some((rows) => rows.some((row) => row.topics.includes(topic))),
  );
  const topic = topics.find((name) => name === field);
  const factIndex = Number(field) || 0;
  const available = entries.filter((entry) => entry.state === "available");
  if (available.length < 2) return null;
  return (
    <details
      ref={details}
      className="comparison-condition"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>{t("Compare one condition across roles")}</summary>
      {open && (
        <>
          <label>
            {t("Condition to compare")}
            <select
              className="text-input"
              value={topic ?? factIndex}
              onChange={(event) => setField(event.target.value)}
            >
              {facts(available[0].job).map(([label], index) => (
                <option key={index} value={index}>
                  {label}
                </option>
              ))}
              {topics.length > 0 && (
                <optgroup label={t("Mentions in job requirements")}>
                  {topics.map((name) => (
                    <option key={name} value={name}>
                      {t(applicationTopicLabels[name])}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
          {topic && (
            <p className="muted">
              {t(
                "These lines match keywords. Check the full posting for exceptions and alternatives.",
              )}
            </p>
          )}
          <dl aria-live="polite" aria-atomic="true">
            {entries.map((entry, index) => {
              if (entry.state !== "available")
                return (
                  <div key={entry.id}>
                    <dt>{t("Selected role {n}", { n: index + 1 })}</dt>
                    <dd>
                      {entry.state === "unavailable"
                        ? t("This role is no longer publicly available.")
                        : t("This role could not load. Please try again.")}
                    </dd>
                  </div>
                );
              const { job } = entry;
              const matched = topic
                ? byRole.get(entry.id)?.filter((row) => row.topics.includes(topic))
                : undefined;
              return (
                <div key={entry.id}>
                  <dt>
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => {
                        const card = document.getElementById(`compared-${entry.id}`);
                        card?.focus({ preventScroll: true });
                        card?.scrollIntoView({ block: "start", inline: "start" });
                      }}
                    >
                      {job.company} · <span lang="en">{job.title}</span>
                      <span className="sr-only"> · {t("Jump to full comparison card")}</span>
                    </button>
                  </dt>
                  <dd>
                    {!topic ? (
                      facts(job)[factIndex][1]
                    ) : matched?.length ? (
                      <ul>
                        {matched.map((row) => (
                          <li key={row.index}>
                            <strong>
                              {row.priority === "mandatory"
                                ? t("Mandatory requirements")
                                : t("Preferred requirements")}
                            </strong>
                            <p lang="en">{row.text}</p>
                            <Link
                              className="text-link"
                              prefetch={false}
                              target="_blank"
                              rel="noopener noreferrer"
                              href={publicRoleRequirementHref(job, row.index)}
                            >
                              {t("View this requirement in the posting")}
                              <span className="sr-only">
                                {" · "}
                                {job.company} · {job.title} · {row.index + 1} ·{" "}
                                {t("Opens in a new tab")}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : job.sources.some((source) => !source.isDemo) ? (
                      <small>{t("No keyword match. Check the original posting.")}</small>
                    ) : null}
                    {job.sources.some((source) => source.isDemo) && (
                      <small>{t("Demonstration listing")}</small>
                    )}
                    {job.sources.some((source) => source.freshness === "uncertain") && (
                      <small>{t("Freshness uncertain")}</small>
                    )}
                    {notListed(job) && <small>{t("Posting was not found at the employer")}</small>}
                  </dd>
                </div>
              );
            })}
          </dl>
        </>
      )}
    </details>
  );
}

export function RoleComparison({
  entries,
  initial,
  openStudy = false,
  focus,
}: {
  entries: ComparisonEntry[] | null;
  initial?: Locale;
  openStudy?: boolean;
  focus?: string;
}) {
  const { t, fmt, locale, setLocale } = useI18n();
  useEffect(() => {
    if (initial) setLocale(initial, { remember: false });
  }, [initial, setLocale]);
  const learning = useMemo(
    () => (entries ? sharedRequiredSkills(entries, focus) : null),
    [entries, focus],
  );
  const [share, setShare] = useState<{ path: string; fallbackUrl: string | null } | null>(null);
  const publicJobs = (entries ?? []).flatMap((entry) =>
    entry.state === "available" && entry.job.sources.some((source) => !source.isDemo)
      ? [entry.job]
      : [],
  );
  const shortlistPath = comparisonHref(publicJobs.map((job) => job.id));
  const shareResult = share?.path === shortlistPath ? share : null;
  const checks = useOpeningChecks();
  function notListed(job: ComparisonJob) {
    const result = checks(job, job.openingId)?.result;
    if (typeof result === "object") return result.status === "not-listed";
    return job.sources.some((source) => source.employerCheck?.status === "not-listed");
  }
  const supported = publicJobs.flatMap((job) => {
    const check = checks(job, job.openingId);
    return check ? [{ job, ...check }] : [];
  });
  const checking = supported.some(({ result }) => result === "checking");
  const completed = supported.every(({ result }) => result && result !== "checking");
  const listed = supported.filter(
    ({ result }) => typeof result === "object" && result.status === "listed",
  ).length;
  const missing = supported.filter(
    ({ result }) => typeof result === "object" && result.status === "not-listed",
  ).length;
  function employerObservation(job: ComparisonJob) {
    const observation = checks(job, job.openingId)?.result;
    if (typeof observation !== "object") return [];
    return [
      employerStatusLabel(observation.status, t) + " · " + observation.checkedAt,
      observation.url,
    ];
  }
  const [marks, setMarks] = useState<Set<string> | null>(null);
  const priorityLabel = (priority: "mandatory" | "preferred") =>
    priority === "mandatory" ? t("Mandatory requirements") : t("Preferred requirements");
  function downloadMarked() {
    if (!marks?.size) return;
    const lines = publicJobs.flatMap((job) => {
      const selected = job.requirements.flatMap(({ priority, items }) =>
        items.flatMap(({ text, index }) => {
          const target = publicRoleRequirementHref(job, index);
          if (!marks.has(target)) return [];
          return [
            "",
            priorityLabel(priority),
            text,
            publicUrl(target),
            t("Practice this requirement") + " · " + publicUrl(requirementPracticeHref(job, index)),
          ];
        }),
      );
      return selected.length ? ["", job.title + " · " + job.company, ...selected] : [];
    });
    downloadFile(
      "requirements-to-review.txt",
      [t("Requirements to revisit"), ...lines, ""].join("\n"),
      "text/plain;charset=utf-8",
    );
  }
  const facts = (job: ComparisonJob) => [
    [t("Location"), job.location || t("Location not specified")],
    [t("Workplace"), job.workplace ? t(job.workplace) : t("Workplace not specified")],
    [t("Level"), job.level ? t(levelLabels[job.level]) : t("Level not specified")],
    [
      t("Salary"),
      job.salary
        ? `${job.salary.currency} ${job.salary.min === null ? t("Unknown lower bound") : fmt.number(job.salary.min)} – ${job.salary.max === null ? t("Unknown upper bound") : fmt.number(job.salary.max)} / ${t(job.salary.interval)}`
        : t("Salary undisclosed"),
    ],
    [
      t("Minimum experience"),
      job.conditions.experienceYears === null
        ? t("Not stated by the source")
        : t("{n} years", { n: job.conditions.experienceYears }),
    ],
    [t("Work authorization"), job.conditions.workAuthorization || t("Not stated by the source")],
    [t("Education"), job.conditions.education || t("Not stated by the source")],
  ];
  const validation = (job: ComparisonJob) =>
    job.lastValidatedAt
      ? t("Last successful validation: {date}.", {
          date:
            new Intl.DateTimeFormat(locale, {
              year: "numeric",
              month: "short",
              day: "numeric",
              timeZone: "UTC",
            }).format(Date.parse(job.lastValidatedAt)) + " UTC",
        })
      : t("Last successful validation: Not yet independently validated.");
  function publicUrl(path: string) {
    return new URL(`${process.env.NEXT_PUBLIC_BASE_PATH || ""}${path}`, window.location.origin)
      .href;
  }
  async function copyShortlist() {
    const url = publicUrl(shortlistPath);
    try {
      await navigator.clipboard.writeText(url);
      setShare({ path: shortlistPath, fallbackUrl: null });
    } catch {
      setShare({ path: shortlistPath, fallbackUrl: url });
    }
  }
  function downloadShortlist() {
    const notes = [
      t("Published role comparison"),
      publicUrl(shortlistPath),
      t(
        "Compare salary only in the same currency and pay period. Remote does not establish worldwide eligibility or work authorization.",
      ),
      ...publicJobs.flatMap((job) => [
        "",
        `${job.title} · ${job.company}`,
        publicUrl(`/roles/${job.id}/`),
        ...facts(job).map(([label, value]) => `${label} · ${value}`),
        validation(job),
        ...employerObservation(job),
        ...job.requirements.flatMap(({ priority, items }) => [
          priorityLabel(priority),
          ...(items.length
            ? items.map(
                ({ text, index }) =>
                  `- ${text}\n  ${publicUrl(publicRoleRequirementHref(job, index))}`,
              )
            : [t("None listed")]),
        ]),
        t("Sources"),
        ...job.sources
          .filter((source) => !source.isDemo && source.employerCheck?.status !== "not-listed")
          .map((source) => `- ${source.publisher} · ${source.url}`),
      ]),
    ].join("\n");
    downloadFile("role-comparison.txt", notes + "\n", "text/plain;charset=utf-8");
  }
  function requirementRow(job: ComparisonJob, item: { text: string; index: number }) {
    const target = publicRoleRequirementHref(job, item.index);
    const allowMark = marks && job.sources.some((source) => !source.isDemo);
    const marked = marks?.has(target) ?? false;
    return (
      <li key={target}>
        {allowMark ? (
          <label className="comparison-mark">
            <input
              type="checkbox"
              checked={marked}
              autoComplete="off"
              onChange={(event) => {
                const next = new Set(marks);
                if (event.target.checked) next.add(target);
                else next.delete(target);
                setMarks(next);
              }}
            />
            <span lang="en">{item.text}</span>
          </label>
        ) : (
          <span lang="en">{item.text}</span>
        )}
        {marked && (
          <Link
            className="text-link comparison-excerpt"
            href={target}
            prefetch={false}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("View this requirement in the posting")}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </Link>
        )}
      </li>
    );
  }
  return (
    <div className="role-comparison">
      <PageHeading
        eyebrow={t("Discover roles")}
        title={t("Compare before you apply.")}
        description={t(
          "Review source facts side by side. Missing details stay unknown; this is not an eligibility assessment or a ranking.",
        )}
        action={
          <Link className="button secondary" href="/jobs/">
            {t("Back to published roles")}
          </Link>
        }
      />
      <p className="notice">
        {t(
          "Compare salary only in the same currency and pay period. Remote does not establish worldwide eligibility or work authorization.",
        )}
      </p>
      {publicJobs.length >= 2 && (
        <section className="comparison-share" aria-label={t("Published role comparison")}>
          <div className="button-row comparison-actions">
            {supported.length >= 2 && (
              <button
                type="button"
                className="button primary"
                disabled={checking}
                onClick={() => supported.forEach((check) => void check.run())}
              >
                <SearchCheck size={18} aria-hidden="true" />
                <span>
                  {t("Check employer listings · {count} of {total}", {
                    count: supported.length,
                    total: publicJobs.length,
                  })}
                </span>
              </button>
            )}
            <button className="button secondary" type="button" onClick={() => void copyShortlist()}>
              {t("Copy shortlist link")}
            </button>
            <button className="button secondary" type="button" onClick={downloadShortlist}>
              {t("Download comparison notes")}
            </button>
            <button
              type="button"
              className="button secondary"
              aria-pressed={marks !== null}
              onClick={() => setMarks(marks ? null : new Set())}
            >
              {marks ? t("Close and clear my selections") : t("Mark requirements to revisit")}
            </button>
          </div>
          {supported.length >= 2 && (checking || completed) && (
            <div className="comparison-checks-summary" role="status">
              {checking
                ? t("Checking employer listings…")
                : t("Found {listed} · Not found {missing} · Could not check {unknown}", {
                    listed,
                    missing,
                    unknown: supported.length - listed - missing,
                  })}
            </div>
          )}
          {supported.length >= 2 && completed && (
            <ul className="comparison-listings">
              {supported.map(({ job, result }) => {
                const status = typeof result === "object" ? result.status : "unavailable";
                const Icon =
                  status === "listed"
                    ? CircleCheck
                    : status === "not-listed"
                      ? CircleMinus
                      : CircleHelp;
                return (
                  <li key={job.versionId}>
                    <a href={`#compared-${job.id}`}>
                      <span className="text-link">
                        {job.company} · {job.title}
                      </span>
                      <span className="comparison-listing-status">
                        <Icon size={16} aria-hidden="true" />
                        {employerStatusLabel(status, t)}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
          {marks && (
            <div className="comparison-review">
              <p>
                {t(
                  "Check the requirements you want to revisit in each role. Your selections stay on this page and are excluded from the shared link and comparison notes.",
                )}
              </p>
              <div className="button-row">
                <span role="status">
                  {t("Marked requirements · {count}", { count: marks.size })}
                </span>
                <button
                  type="button"
                  className="button secondary"
                  disabled={!marks.size}
                  onClick={downloadMarked}
                >
                  {t("Download marked requirements")}
                </button>
              </div>
              {marks.size > 0 && <MarkedPractice jobs={publicJobs} marks={marks} />}
            </div>
          )}
          {shareResult && !shareResult.fallbackUrl && (
            <p role="status">{t("Shortlist link copied.")}</p>
          )}
          {shareResult?.fallbackUrl && (
            <label>
              {t("Shortlist link")}
              <input
                className="text-input"
                type="url"
                readOnly
                value={shareResult.fallbackUrl}
                onFocus={(event) => event.currentTarget.select()}
              />
            </label>
          )}
          <ComparisonReply
            key={publicJobs.map((job) => job.versionId).join(",")}
            jobs={publicJobs}
            notListed={notListed}
            publicUrl={publicUrl}
          />
          {process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && (
            <ComparisonTracking key={shortlistPath} jobs={publicJobs} />
          )}
        </section>
      )}
      {entries && <CompareCondition entries={entries} facts={facts} notListed={notListed} />}
      {entries && learning && (
        <ComparisonLearning
          key={`${openStudy}:${focus ?? ""}:${entries
            .map((entry) => (entry.state === "available" ? entry.job.versionId : entry.id))
            .join(",")}`}
          initiallyOpen={openStudy}
          {...learning}
        />
      )}
      {entries && (
        <p className="muted comparison-scroll-hint">
          {t("Swipe or scroll horizontally to compare roles.")}
        </p>
      )}
      {!entries ? (
        <section className="panel">
          <h2>{t("Choose two or three published roles")}</h2>
          <p>{t("Return to the catalog and select roles to compare. No account is needed.")}</p>
        </section>
      ) : (
        <div
          className="role-comparison-grid"
          role="region"
          aria-label={t("Role comparison cards")}
          tabIndex={0}
        >
          {entries.map((entry, i) =>
            entry.state !== "available" ? (
              <article className="panel" key={entry.id}>
                <h2>{t("Selected role {n}", { n: i + 1 })}</h2>
                <p role="status">
                  {entry.state === "unavailable"
                    ? t("This role is no longer publicly available.")
                    : t("This role could not load. Please try again.")}
                </p>
                <Link className="text-link" href={`/roles/${entry.id}/`}>
                  {t("Check this role again")}
                </Link>
              </article>
            ) : (
              <article className="panel" key={entry.id} id={`compared-${entry.id}`} tabIndex={-1}>
                <small>{entry.job.company}</small>
                <h2 lang="en">
                  <Link href={`/roles/${entry.id}/`}>{entry.job.title}</Link>
                </h2>
                {entry.job.sources.some((s) => s.isDemo) && (
                  <p className="pill">{t("Demonstration listing")}</p>
                )}
                {entry.job.sources.some((s) => s.freshness === "uncertain") && (
                  <p className="pill">{t("Freshness uncertain")}</p>
                )}
                {entry.job.sources.some((source) => !source.isDemo) && (
                  <p className="muted comparison-source-check">
                    {entry.job.lastValidatedAt ? (
                      <time dateTime={entry.job.lastValidatedAt}>{validation(entry.job)}</time>
                    ) : (
                      validation(entry.job)
                    )}
                  </p>
                )}
                {entry.job.openingId && (
                  <OpeningStatus
                    key={entry.job.versionId + entry.job.openingId}
                    job={entry.job}
                    sourceId={entry.job.openingId}
                    checks={checks}
                  />
                )}
                {entry.job.sources.some((source) => source.employerCheck) && (
                  <section aria-label={t("Employer posting checks")}>
                    <ul>
                      {entry.job.sources.map(
                        (source) =>
                          source.employerCheck && (
                            <li key={source.url}>
                              {source.name}
                              <EmployerCheckStatus check={source.employerCheck} />
                            </li>
                          ),
                      )}
                    </ul>
                  </section>
                )}
                <dl>
                  {facts(entry.job).map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                {entry.job.sources.some((source) => !source.isDemo) && (
                  <ApplicationMentions
                    key={entry.job.versionId}
                    job={entry.job}
                    comparison
                    requirements={
                      entry.job.requirements.find((group) => group.priority === "mandatory")
                        ?.items ?? []
                    }
                  />
                )}
                {entry.job.requirements.map((group) => (
                  <section key={group.priority}>
                    <h3>{priorityLabel(group.priority)}</h3>
                    {group.items.length ? (
                      <>
                        <ul>
                          {group.items.slice(0, 5).map((item) => requirementRow(entry.job, item))}
                        </ul>
                        {group.items.length > 5 && (
                          <details className="comparison-more">
                            <summary>
                              {t("More requirements · {count}", { count: group.items.length - 5 })}
                            </summary>
                            <ul>
                              {group.items.slice(5).map((item) => requirementRow(entry.job, item))}
                            </ul>
                          </details>
                        )}
                      </>
                    ) : (
                      <p className="muted">{t("None listed")}</p>
                    )}
                  </section>
                ))}
                <h3>{t("Sources")}</h3>
                <ul>
                  {entry.job.sources.map((source) => (
                    <li key={source.url}>
                      <a
                        className="text-link"
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {source.publisher} ↗
                      </a>
                    </li>
                  ))}
                </ul>
                <Link className="button secondary" href={`/roles/${entry.id}/`}>
                  {t("Full role details and sources")}
                </Link>
              </article>
            ),
          )}
        </div>
      )}
    </div>
  );
}
