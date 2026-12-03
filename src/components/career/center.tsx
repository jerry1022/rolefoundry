"use client";
import "./styles.css";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { z } from "zod";
import { useI18n, msg } from "@/lib/i18n";
import { PageHeading } from "../ui/page-heading";
import { createApplicationClient } from "@/modules/applications/adapters/http-client";
import { createHttpProfileClient } from "@/modules/profile/adapters/http-client";
import { createBrowserTransport } from "@/modules/platform/browser-http";
import { createCatalogClient } from "@/modules/jobs/adapters/http-client";
import { createLearningClient } from "@/modules/learning/adapters/http-client";
import { applicationAgenda, agendaCalendar } from "@/modules/applications/agenda";
import type { Application } from "@/modules/applications/model";
import type { CapabilityEvidence } from "@/modules/profile/model";
import { sessionSchema, type InterviewSession } from "@/modules/interview/model";
import { nextPracticeActions } from "@/modules/interview/next-actions";
import { skillLabels, type Skill } from "@/modules/skills/catalog";
import { InterviewGrowth } from "../interview/growth";
import type { LearningPlan } from "@/modules/learning/model";
import { NotificationSettings } from "../notifications/settings";

const apps = createApplicationClient(),
  profile = createHttpProfileClient(),
  request = createBrowserTransport(),
  catalog = createCatalogClient(),
  learning = createLearningClient();
export function CareerCenter() {
  const { t, fmt } = useI18n();
  const [applications, setApplications] = useState<Application[]>([]);
  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [evidence, setEvidence] = useState<CapabilityEvidence[]>([]);
  const [plans, setPlans] = useState<Pick<LearningPlan, "id" | "jobId" | "status" | "createdAt">[]>(
    [],
  );
  const [changed, setChanged] = useState<Set<string>>(new Set());
  const [errors, setErrors] = useState<string[]>([]),
    [busy, setBusy] = useState(true);
  const [selected, setSelected] = useState<Skill>("rag");
  const [notification, setNotification] = useState("");
  const connected = process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true";
  const refresh = useCallback(async () => {
    if (!connected) {
      setBusy(false);
      return;
    }
    setBusy(true);
    const failures: string[] = [];
    await Promise.allSettled([
      (async () => {
        try {
          let cursor: string | undefined;
          const records: Application[] = [];
          do {
            const page = await apps.list(cursor);
            records.push(...page.data);
            cursor = page.nextCursor ?? undefined;
          } while (cursor && records.length < 500);
          setApplications(records);
          if (cursor) failures.push(msg("More records are available in the full workspace."));
          if (process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true") {
            const results = await Promise.allSettled(
              records.slice(0, 30).map(async (a) => ({ a, job: await catalog.find(a.jobId) })),
            );
            setChanged(
              new Set(
                results.flatMap((r) =>
                  r.status === "fulfilled" && r.value.job.versionId !== r.value.a.jobVersionId
                    ? [r.value.a.jobId]
                    : [],
                ),
              ),
            );
            if (results.some((r) => r.status === "rejected") || records.length > 30)
              failures.push(
                msg(
                  "Some job changes could not be checked. Open the job catalog for current details.",
                ),
              );
          }
        } catch {
          failures.push(msg("Application reminders could not be loaded."));
        }
      })(),
      (async () => {
        try {
          setSessions(
            z.object({ sessions: z.array(sessionSchema) }).parse((await request("interviews")).data)
              .sessions,
          );
        } catch {
          failures.push(msg("Interview activity could not be loaded."));
        }
      })(),
      (async () => {
        try {
          const records: CapabilityEvidence[] = [];
          let cursor: string | undefined;
          do {
            const page = await profile.list({ limit: 100, ...(cursor ? { cursor } : {}) });
            records.push(...page.data);
            cursor = page.nextCursor ?? undefined;
          } while (cursor && records.length < 500);
          setEvidence(records);
          if (cursor) failures.push(msg("More records are available in the full workspace."));
        } catch {
          failures.push(msg("Skill evidence could not be loaded."));
        }
      })(),
      (async () => {
        try {
          const history = await learning.list();
          setPlans(history.data);
          if (history.nextCursor)
            failures.push(msg("More records are available in the full workspace."));
        } catch {
          failures.push(msg("Learning activity could not be loaded."));
        }
      })(),
    ]);
    setErrors([...new Set(failures)]);
    setBusy(false);
  }, [connected]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const agenda = applicationAgenda(applications, changed);
  const practice = nextPracticeActions(sessions, Date.now());
  const activePlan = plans.find((p) => p.status === "succeeded");
  const actions = [
    ...agenda
      .filter((a) => a.due && Date.parse(a.due) <= Date.now() + 86400000)
      .map((a) => ({ key: a.id, label: a.title, detail: a.detail, href: a.href })),
    ...practice.map((a) => ({
      key: a.session.id + ":" + a.kind + ":" + (a.index ?? 0),
      label: t(
        a.kind === "continue"
          ? "Continue practice"
          : a.kind === "report"
            ? "Generate feedback"
            : "Try this next",
      ),
      detail: fmt.date(a.session.created_at),
      href: `/interviews/?session=${a.session.id}`,
    })),
    ...(activePlan
      ? [
          {
            key: "learning",
            label: t("Learning path"),
            detail: t("Continue your saved learning plan."),
            href: "/learning/",
          },
        ]
      : []),
  ].slice(0, 3);
  const selectedEvidence = evidence.filter((e) =>
    (e.canonicalSkills ?? e.skills).includes(selected),
  );
  const courses = [
    ...new Map(
      sessions
        .flatMap((s) => s.report?.courses ?? [])
        .filter((c) => c.skill === selected)
        .map((c) => [c.id, c]),
    ).values(),
  ];
  const notify = async () => {
    if (!("Notification" in window)) {
      setNotification(t("Browser notifications are unavailable."));
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      setNotification(t("Browser notifications were not enabled."));
      return;
    }
    const due = agenda.filter((a) => a.due && Date.parse(a.due) <= Date.now() + 86400000);
    for (const a of due.slice(0, 5)) new Notification(a.title, { body: a.detail, tag: a.id });
    setNotification(
      t("Reminders sent for this visit. Calendar reminders can work while the site is closed."),
    );
  };
  const calendar = () => {
    const url = URL.createObjectURL(
      new Blob([agendaCalendar(agenda, new Date().toISOString())], {
        type: "text/calendar;charset=utf-8",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "rolefoundry-reminders.ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="career-center">
      <PageHeading
        eyebrow={t("YOUR NEXT CHAPTER")}
        title={t("Career command center")}
        description={t(
          "Your applications, practice and learning in one place. Start with three useful actions.",
        )}
      />
      {!connected && (
        <p className="notice">
          {t("Sign in to connect your private career activity.")}{" "}
          <Link prefetch={false} href="/account/">
            {t("Account & privacy")}
          </Link>
        </p>
      )}
      {errors.length > 0 && (
        <div className="notice" role="alert">
          <Link prefetch={false} href="/account/">
            {t("Account & privacy")}
          </Link>
          {errors.map((e) => (
            <p key={e}>{t(e)}</p>
          ))}
        </div>
      )}
      <button className="button secondary" disabled={busy} onClick={() => void refresh()}>
        {busy ? t("Loading…") : t("Refresh activity")}
      </button>
      <section className="career-stats" aria-label={t("Career activity")}>
        {[
          [msg("Applications"), applications.length],
          [msg("Interview history"), sessions.length],
          [msg("Skill evidence"), evidence.length],
        ].map(([label, value]) => (
          <article className="panel" key={label}>
            <span>{t(String(label))}</span>
            <strong>{busy ? "…" : value}</strong>
          </article>
        ))}
      </section>
      <section className="panel">
        <h2>{t("Today's three actions")}</h2>
        {actions.length ? (
          <ol className="career-actions">
            {actions.map((a) => (
              <li key={a.key}>
                <Link prefetch={false} href={a.href}>
                  {a.label}
                </Link>
                <p>{a.detail}</p>
              </li>
            ))}
          </ol>
        ) : (
          <p>
            {busy
              ? t("Loading…")
              : t("No actions are due. Save a role, start an interview or create a learning plan.")}
          </p>
        )}
        <div className="career-links">
          <Link prefetch={false} className="button secondary" href="/jobs/">
            {t("Discover roles")}
          </Link>
          <Link prefetch={false} className="button secondary" href="/interviews/">
            {t("Start practice")}
          </Link>
          <Link prefetch={false} className="button secondary" href="/learning/">
            {t("Learning path")}
          </Link>
          <Link prefetch={false} className="button secondary" href="/showcase/">
            {t("Portfolio showcase")}
          </Link>
        </div>
      </section>
      <section id="reminders" className="panel">
        <h2>{t("Notifications & reminders")}</h2>
        <p>
          {t(
            "Dates come from your saved follow-ups. Source warnings and checked job changes appear here.",
          )}
        </p>
        <div className="career-links">
          <button
            className="button secondary"
            disabled={!agenda.some((a) => a.due)}
            onClick={calendar}
          >
            {t("Export calendar reminders")}
          </button>
          <button
            className="button secondary"
            onClick={() => void notify()}
            disabled={!connected || busy}
          >
            {t("Show browser reminders")}
          </button>
        </div>
        {notification && <p role="status">{notification}</p>}
        {!agenda.length && <p>{t("No reminders yet. Add a follow-up date in Applications.")}</p>}
        <ul className="career-reminders">
          {agenda.map((a) => (
            <li key={a.id}>
              <span className="badge">
                {t(
                  a.kind === "source"
                    ? msg("Source unavailable")
                    : a.kind === "change"
                      ? msg("Job details changed")
                      : msg("Follow-up"),
                )}
              </span>{" "}
              <Link prefetch={false} href={a.href}>
                {a.title}
              </Link>
              <p>
                {a.detail}
                {a.due ? ` · ${fmt.date(a.due)}` : ""}
              </p>
            </li>
          ))}
        </ul>
      </section>
      {connected && <NotificationSettings />}
      <section className="panel">
        <p className="eyebrow">{t("EVIDENCE CONSTELLATION")}</p>
        <h2>{t("Interactive skill map")}</h2>
        <p>
          {t(
            "Select a skill to explore your saved evidence and report resources. Connections indicate topics, not proficiency.",
          )}
        </p>
        <div className="skill-map-layout">
          <div className="skill-constellation" role="group" aria-label={t("Interactive skill map")}>
            <svg viewBox="0 0 400 400" aria-hidden="true">
              {Object.keys(skillLabels).map((id, i) => {
                const angle = (i * 2 * Math.PI) / 9;
                return (
                  <line
                    key={id}
                    x1="200"
                    y1="200"
                    x2={Number((200 + Math.cos(angle) * 150).toFixed(3))}
                    y2={Number((200 + Math.sin(angle) * 150).toFixed(3))}
                  />
                );
              })}
            </svg>
            <span className="skill-map-center">{t("Skill evidence")}</span>
            {Object.entries(skillLabels).map(([id, label], i) => {
              const angle = (i * 2 * Math.PI) / 9;
              const count = evidence.filter((e) =>
                (e.canonicalSkills ?? e.skills).includes(id),
              ).length;
              return (
                <button
                  key={id}
                  aria-pressed={selected === id}
                  className="skill-node"
                  style={{
                    left: `${Number((50 + Math.cos(angle) * 36).toFixed(3))}%`,
                    top: `${Number((50 + Math.sin(angle) * 36).toFixed(3))}%`,
                  }}
                  onClick={() => setSelected(id as Skill)}
                >
                  {t(label)}
                  <small>{count}</small>
                </button>
              );
            })}
          </div>
          <div className="skill-map-detail" aria-live="polite">
            <h3>{t(skillLabels[selected])}</h3>
            {!selectedEvidence.length && <p>{t("No saved evidence for this skill yet.")}</p>}
            {selectedEvidence.map((e) => (
              <article key={e.id}>
                <h4>{e.label}</h4>
                <p>{e.context}</p>
                <small>
                  {e.source} · {fmt.date(e.observedAt)}
                </small>
                {e.url?.startsWith("https://") && (
                  <p>
                    <a href={e.url} target="_blank" rel="noreferrer">
                      {t("View evidence")}
                    </a>
                  </p>
                )}
              </article>
            ))}
            <h4>{t("Resources for your gaps")}</h4>
            {courses.length ? (
              courses.map((c) => (
                <p key={c.id}>
                  <a href={c.url} target="_blank" rel="noreferrer">
                    {c.title}
                  </a>
                </p>
              ))
            ) : (
              <p>
                {t(
                  "No matching published DeepLearning.AI resource is available yet. Use the original practice tasks above.",
                )}
              </p>
            )}
            <Link prefetch={false} href="/skills/">
              {t("My skill profile")}
            </Link>
          </div>
        </div>
      </section>
      <InterviewGrowth
        sessions={sessions}
        onOpen={(s) => {
          window.location.assign(
            `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/interviews/?session=${encodeURIComponent(s.id)}`,
          );
        }}
      />
    </div>
  );
}
