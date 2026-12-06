"use client";
import "./styles.css";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { useI18n, msg } from "@/lib/i18n";
import { PageHeading } from "../ui/page-heading";
import { createApplicationClient } from "@/modules/applications/adapters/http-client";
import { createHttpProfileClient } from "@/modules/profile/adapters/http-client";
import { createBrowserTransport } from "@/modules/platform/browser-http";
import { createCatalogClient } from "@/modules/jobs/adapters/http-client";
import { createLearningClient } from "@/modules/learning/adapters/http-client";
import { applicationAgenda, agendaCalendar } from "@/modules/applications/agenda";
import { applicationStudyId, hasTrackedRoleStudy } from "@/modules/applications/record-state";
import type { Application } from "@/modules/applications/model";
import type { CapabilityEvidence } from "@/modules/profile/model";
import { sessionSchema, type InterviewSession } from "@/modules/interview/model";
import { dueInterviewActions } from "@/modules/interview/next-actions";
import { interviewPracticeHref } from "@/modules/interview/practice-portfolio";
import { courseLessons, matchingCourseLesson } from "@/modules/learning/course-lessons";
import { skillLabels, type Skill } from "@/modules/skills/catalog";
import {
  dailyActionsId,
  dailyMinutesFromSearch,
  dailyTimeOptions,
  parseDailyMinutes,
  type DailyMinutes,
} from "@/modules/outcomes/daily-time";
import { InterviewGrowth } from "../interview/growth";
import type { LearningPlan } from "@/modules/learning/model";
import { NotificationSettings } from "../notifications/settings";
import { ApplicationError } from "@/modules/platform/errors";
import {
  dailySnapshotSchema,
  dailySuggestions,
  selectDailyActions,
  savedRadarSearchHref,
  type DailySnapshot,
  type DailySuggestion,
  type DailyKind,
} from "@/modules/outcomes/daily";
import {
  unknownStartingActivity,
  hasWorkExample,
  startingSuggestions,
  type StartingKind,
} from "@/modules/outcomes/starting-actions";
type CareerAction = Omit<DailySuggestion, "kind"> & {
  label: string;
  category: string;
  application?: Pick<Application, "id" | "title" | "company">;
  studyHref?: string;
};

const startingLabels: Record<StartingKind, { label: string; detail: string }> = {
  target: {
    label: msg("Choose one target role"),
    detail: msg("Open the original posting and pick a role worth preparing for."),
  },
  "work-example": {
    label: msg("Add one work example"),
    detail: msg("Record what you built, your contribution and a result you can explain."),
  },
  interview: {
    label: msg("Start a practice interview"),
    detail: msg("Create a practice session and work through a question."),
  },
};
const dailyLabels: Record<DailyKind, string> = {
  "packet-source": msg("Verify the opening for your saved preparation"),
  "packet-evidence": msg("Check the evidence in your preparation"),
  "packet-letter": msg("Personalize your saved cover letter"),
  "packet-destination": msg("Confirm where to submit your application"),
  "project-baseline": msg("Work on your project's baseline"),
  "project-evaluation": msg("Test your project and record failures"),
  "project-readme": msg("Explain your project in its README"),
  "feedback-review": msg("Reflect on your recorded interview feedback"),
  "feedback-draft": msg("Draft a stronger answer to your recorded question"),
  "radar-setup": msg("Choose constraints for your job radar"),
  "radar-review": msg("Review your job radar for new openings"),
  "radar-saved-searches": msg("Reopen your saved radar searches"),
};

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
  const [daily, setDaily] = useState<DailySnapshot | null>(null),
    [dailyMinutes, setDailyMinutes] = useState<DailyMinutes>(30);
  const dailySection = useRef<HTMLElement>(null);
  useEffect(() => {
    const sync = () => {
      setDailyMinutes(dailyMinutesFromSearch(new URLSearchParams(location.search)) ?? 30);
      if (location.hash === `#${dailyActionsId}`) dailySection.current?.focus();
    };
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  const generation = useRef(0),
    hadPrivateActivity = useRef(false);
  const [guest, setGuest] = useState(false);
  const [activityOwner, setActivityOwner] = useState<string | null>(null);
  const [starting, setStarting] = useState(unknownStartingActivity);
  const refresh = useCallback(async () => {
    if (!connected) {
      setBusy(false);
      return;
    }
    const stamp = ++generation.current;
    // Clear the prior snapshot before requests: a failed refresh must not retain private activity.
    setBusy(true);
    setActivityOwner(null);
    setStarting(unknownStartingActivity());
    setApplications([]);
    setSessions([]);
    setEvidence([]);
    setPlans([]);
    setChanged(new Set());
    setDaily(null);
    setNotification("");
    setErrors([]);
    setGuest(false);
    const failures: string[] = [];
    const startingActivity = unknownStartingActivity();
    let denied = false,
      unauthorized = false,
      forbidden = false,
      ownerId: string | null = null;
    let records: Application[] = [],
      interviews: InterviewSession[] = [],
      observations: CapabilityEvidence[] = [],
      history: typeof plans = [],
      updates = new Set<string>(),
      snapshot: DailySnapshot | null = null;
    const ownerMatches = (id?: string) => {
      if (!id) {
        denied = true;
        return;
      }
      if (ownerId && ownerId !== id) denied = true;
      ownerId = id;
    };
    const failed = (e: unknown, message: string) => {
      if (e instanceof ApplicationError && [401, 403].includes(e.status)) {
        denied = true;
        if (e.status === 401) unauthorized = true;
        if (e.status === 403) forbidden = true;
      }
      failures.push(message);
    };
    await Promise.allSettled([
      (async () => {
        try {
          let cursor: string | undefined;
          const cursors = new Set<string>();
          do {
            const page = await apps.list(cursor);
            ownerMatches(page.ownerId);
            records.push(...page.data);
            cursor = page.nextCursor ?? undefined;
            if (cursor && cursors.has(cursor)) throw Error("repeated cursor");
            if (cursor) cursors.add(cursor);
          } while (cursor && records.length < 500);
          startingActivity.applications = records.length > 0 ? true : cursor ? null : false;
          if (cursor) failures.push(msg("More records are available in the full workspace."));
          if (process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true") {
            const catalogRecords = records.filter(
              (a): a is Application & { jobId: string } => a.targetKind !== "external" && !!a.jobId,
            );
            const results = await Promise.allSettled(
              catalogRecords
                .slice(0, 30)
                .map(async (a) => ({ a, job: await catalog.find(a.jobId) })),
            );
            updates = new Set(
              results.flatMap((r) =>
                r.status === "fulfilled" && r.value.job.versionId !== r.value.a.jobVersionId
                  ? [r.value.a.jobId]
                  : [],
              ),
            );
            if (results.some((r) => r.status === "rejected") || catalogRecords.length > 30)
              failures.push(
                msg(
                  "Some job changes could not be checked. Open the job catalog for current details.",
                ),
              );
          }
        } catch (e) {
          records = [];
          startingActivity.applications = null;
          failed(e, msg("Application reminders could not be loaded."));
        }
      })(),
      (async () => {
        try {
          const listing = z
            .object({ ownerId: z.uuid(), sessions: z.array(sessionSchema) })
            .safeParse((await request("interviews")).data);
          if (!listing.success) {
            denied = true;
            throw Error("Invalid private interview listing");
          }
          ownerMatches(listing.data.ownerId);
          interviews = listing.data.sessions;
          startingActivity.interview = interviews.length > 0;
        } catch (e) {
          failed(e, msg("Interview activity could not be loaded."));
        }
      })(),
      (async () => {
        try {
          let cursor: string | undefined;
          const cursors = new Set<string>();
          do {
            const page = await profile.list({ limit: 50, ...(cursor ? { cursor } : {}) });
            ownerMatches(page.ownerId);
            observations.push(...page.data);
            cursor = page.nextCursor ?? undefined;
            if (cursor && cursors.has(cursor)) throw Error("repeated cursor");
            if (cursor) cursors.add(cursor);
          } while (cursor && observations.length < 500);
          startingActivity.workExample = hasWorkExample(observations)
            ? true
            : cursor
              ? null
              : false;
          if (cursor) failures.push(msg("More records are available in the full workspace."));
        } catch (e) {
          observations = [];
          startingActivity.workExample = null;
          failed(e, msg("Skill evidence could not be loaded."));
        }
      })(),
      (async () => {
        try {
          const page = await learning.list();
          ownerMatches(page.ownerId);
          history = page.data;
          startingActivity.learning = history.length > 0 ? true : page.nextCursor ? null : false;
          if (page.nextCursor)
            failures.push(msg("More records are available in the full workspace."));
        } catch (e) {
          failed(e, msg("Learning activity could not be loaded."));
        }
      })(),
      (async () => {
        try {
          snapshot = dailySnapshotSchema.parse((await request("outcomes/daily/")).data);
          ownerMatches(snapshot.ownerId);
          startingActivity.preparation = snapshot.packets.length > 0;
        } catch (e) {
          failed(e, msg("Saved preparation, project and feedback actions could not be loaded."));
        }
      })(),
    ]);
    if (stamp !== generation.current) return;
    if (denied) {
      if (unauthorized && !forbidden && ownerId === null && !hadPrivateActivity.current)
        setGuest(true);
      else
        setErrors([
          msg("Your account changed or signed out. Sign in and refresh your private activity."),
        ]);
    } else {
      setActivityOwner(ownerId);
      setStarting(startingActivity);
      if (ownerId !== null) hadPrivateActivity.current = true;
      setApplications(records);
      setSessions(interviews);
      setEvidence(observations);
      setPlans(history);
      setChanged(updates);
      setDaily(snapshot);
      setErrors([...new Set(failures)]);
    }
    setBusy(false);
  }, [connected]);
  useEffect(() => {
    void refresh();
    const focus = () => void refresh();
    const visible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", focus);
    document.addEventListener("visibilitychange", visible);
    return () => {
      generation.current++;
      window.removeEventListener("focus", focus);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [refresh]);
  const agenda = applicationAgenda(applications, changed);
  const practice = dueInterviewActions(sessions, Date.now());
  const applicationsById = new Map(
    applications
      .filter((application) => application.ownerId === activityOwner)
      .map((application) => [application.id, application]),
  );
  const activePlan = plans.find((p) => p.status === "succeeded");
  const now = Date.now();
  const candidates: CareerAction[] = [
    ...(activityOwner && !busy
      ? startingSuggestions(starting).map((item) => ({
          ...item,
          label: t(startingLabels[item.kind].label),
          detail: t(startingLabels[item.kind].detail),
        }))
      : []),
    ...agenda
      .filter((a) => a.kind === "followup" && a.due && Date.parse(a.due) <= now + 86400000)
      .map((a) => {
        const application = applicationsById.get(a.applicationId);
        const studyHref =
          process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" &&
          application &&
          hasTrackedRoleStudy(application)
            ? `${a.href}#${applicationStudyId}`
            : undefined;
        return {
          key: a.id,
          label: a.title,
          detail: a.detail,
          href: a.href,
          minutes: 10,
          priority: 0,
          order: Date.parse(a.due!),
          category: "followup",
          studyHref,
        };
      }),
    ...(daily
      ? dailySuggestions(daily, Date.now()).map((a) => ({
          ...a,
          label: t(dailyLabels[a.kind]),
          category: a.kind.split("-")[0],
        }))
      : []),
    ...practice.map((action) => {
      const { session, kind } = action;
      const item = kind === "practice" ? action.item : null;
      const course = item && session.report?.courses.find((entry) => entry.id === item.courseId);
      const lesson =
        item?.lesson &&
        course &&
        matchingCourseLesson(course.url, courseLessons[item.lesson].skill) === item.lesson
          ? courseLessons[item.lesson].title
          : null;
      return {
        key: `${session.id}:${kind}:${action.index ?? 0}`,
        label: lesson
          ? t("Review {lesson}", { lesson })
          : t(
              kind === "continue"
                ? "Continue practice"
                : kind === "report"
                  ? "Generate feedback"
                  : "Review a practice task",
            ),
        detail: item?.practice ?? fmt.date(session.created_at),
        application: session.application_id
          ? applicationsById.get(session.application_id)
          : undefined,
        href:
          kind === "practice"
            ? interviewPracticeHref(session.id, action.index, dailyMinutes)
            : `/interviews/?session=${session.id}`,
        minutes: item?.minutes ?? (kind === "report" ? 5 : 20),
        priority: 40,
        order: action.due,
        category: "practice",
      };
    }),
    ...(activePlan && daily?.weeklyHours !== 0
      ? [
          {
            key: "learning",
            label: t("Learning path"),
            detail: t("Continue your saved learning plan."),
            href: "/learning/",
            minutes: 20,
            priority: 60,
            order: 0,
            category: "learning",
          },
        ]
      : []),
  ];
  const actions = selectDailyActions(candidates, dailyMinutes);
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
    const stamp = generation.current;
    if (!("Notification" in window)) {
      setNotification(t("Browser notifications are unavailable."));
      return;
    }
    const permission = await Notification.requestPermission();
    if (stamp !== generation.current) return;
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
  if (guest)
    return (
      <div className="career-center">
        <PageHeading
          eyebrow={t("YOUR NEXT CHAPTER")}
          title={t("Career command center")}
          description={t(
            "Save applications, reminders and interview practice in your private workspace.",
          )}
        />
        <section className="panel">
          <h2>{t("Sign in to connect your private career activity.")}</h2>
          <div className="button-row">
            <Link prefetch={false} className="button primary" href="/account/">
              {t("Account & privacy")}
            </Link>
            <Link prefetch={false} className="button secondary" href="/#openings">
              {t("Browse roles")}
            </Link>
            <Link prefetch={false} className="button secondary" href="/prepare/">
              {t("Paste a job description")}
            </Link>
          </div>
          <button className="button secondary" disabled={busy} onClick={() => void refresh()}>
            {busy ? t("Loading…") : t("Refresh activity")}
          </button>
        </section>
      </div>
    );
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
          {
            label: msg("Applications"),
            value: applications.length,
            known: starting.applications !== null || applications.length > 0,
          },
          {
            label: msg("Interview history"),
            value: sessions.length,
            known: starting.interview !== null || sessions.length > 0,
          },
          {
            label: msg("Skill evidence"),
            value: evidence.length,
            known: starting.workExample !== null || evidence.length > 0,
          },
        ].map((metric) => (
          <article className="panel" key={metric.label}>
            <span>{t(metric.label)}</span>
            <strong aria-label={!busy && !metric.known ? t("Activity unavailable") : undefined}>
              {busy ? "…" : metric.known ? metric.value : "—"}
            </strong>
          </article>
        ))}
      </section>
      <section
        id={dailyActionsId}
        ref={dailySection}
        tabIndex={-1}
        className="panel"
        aria-labelledby="daily-actions-heading"
      >
        <h2 id="daily-actions-heading">{t("Today's three actions")}</h2>
        <p>
          {t(
            "Choose time you have today. These estimates suggest small next steps; they do not complete work or send applications.",
          )}
        </p>
        <label className="daily-time">
          {t("Available time today")}
          <select
            className="text-input"
            aria-label={t("Available time today")}
            value={dailyMinutes}
            onChange={(event) => {
              const minutes = parseDailyMinutes(event.target.value);
              if (minutes === undefined) return;
              const url = new URL(location.href);
              url.searchParams.set("dailyMinutes", String(minutes));
              history.replaceState(null, "", url);
              setDailyMinutes(minutes);
            }}
          >
            {dailyTimeOptions.map((minutes) => (
              <option value={minutes} key={minutes}>
                {t("{minutes} minutes", { minutes })}
              </option>
            ))}
          </select>
        </label>
        {!busy && actions.length > 0 && (
          <p>
            {t("{count} steps · about {minutes} minutes", {
              count: actions.length,
              minutes: actions.reduce((n, a) => n + a.minutes, 0),
            })}
          </p>
        )}
        {actions.length ? (
          <ol className="career-actions">
            {actions.map((a, index) => {
              const { application } = a;
              const role = application ? `${application.title} · ${application.company}` : null;
              return (
                <li key={a.key}>
                  <Link
                    prefetch={false}
                    href={a.href}
                    aria-describedby={[
                      role ? `daily-role-${index}` : null,
                      `daily-description-${index}`,
                      `daily-estimate-${index}`,
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <span>{a.label}</span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                  {application && role && (
                    <p id={`daily-role-${index}`}>
                      <Link
                        className="text-link"
                        href={`/applications/?application=${application.id}`}
                        prefetch={false}
                        aria-label={t("Open application for {role}", { role })}
                      >
                        {role}
                      </Link>
                    </p>
                  )}
                  <p id={`daily-description-${index}`}>{a.detail}</p>
                  <small id={`daily-estimate-${index}`}>
                    {t("About {minutes} minutes", { minutes: a.minutes })}
                  </small>
                  {a.studyHref && (
                    <p>
                      <Link
                        className="text-link"
                        href={a.studyHref}
                        prefetch={false}
                        aria-describedby={`daily-description-${index}`}
                      >
                        {t("DeepLearning.AI practice for this role")}
                      </Link>
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        ) : (
          <p>
            {busy
              ? t("Loading…")
              : errors.length > 0
                ? t("Some activity could not be loaded. Refresh to check your next steps.")
                : !connected
                  ? t("Sign in to connect your private career activity.")
                  : t(
                      "No actions are due. Save a role, start an interview or create a learning plan.",
                    )}
          </p>
        )}
        <div className="career-links">
          {!busy &&
            daily?.radar.hasSavedSearches &&
            !actions.some((a) => a.href === savedRadarSearchHref) && (
              <Link prefetch={false} className="button secondary" href={savedRadarSearchHref}>
                {t(dailyLabels["radar-saved-searches"])}
              </Link>
            )}
          <Link prefetch={false} className="button secondary" href="/radar/">
            {t("Personal job radar")}
          </Link>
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
                    : a.kind === "employer"
                      ? msg("Posting was not found at the employer")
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
      {connected && !busy && activityOwner && (
        <NotificationSettings key={activityOwner} ownerId={activityOwner} />
      )}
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
