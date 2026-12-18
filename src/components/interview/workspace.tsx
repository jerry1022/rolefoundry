"use client";
import "./styles.css";
import { GuardedLink as Link, useNavigationCheck } from "../ui/navigation-guard";
import { InterviewPlanCalendar } from "./plan-calendar";
import { downloadFile } from "@/lib/download-file";
import { InterviewPracticeTask } from "./practice-task";
import { InterviewCreditWallet, readCheckoutReport } from "./credit-wallet";
import { InterviewCreditHistory } from "./credit-history";
import {
  interviewCreditModeSchema,
  type InterviewCreditMode,
} from "@/modules/interview/credit-checkout";
import { InterviewNextPractice } from "./next-practice";
import { InterviewCourseShortlist } from "./course-shortlist-action";
import {
  nextPracticeActions,
  practiceLessonId,
  reportStudyForAnswer,
} from "@/modules/interview/next-actions";
import { InterviewVoiceInput } from "./voice-input";
import { InterviewGrowth } from "./growth";
import { InterviewCareerOffer } from "./career-offer";
import { InterviewRoleOffer, InterviewSignInLink } from "./role-offer";
import {
  InterviewTrackedRoleOffer,
  matchesTrackedRole,
  trackedRoleTarget,
} from "./tracked-role-offer";
import { InterviewWarmupLink } from "./warmup-link";
import { ReportBudget } from "./report-budget";
import { ReportProgress } from "./report-progress";
import { ReportAllowanceReset } from "./report-allowance-reset";
import { InterviewRetakeReflection } from "./retake-reflection";
import { InterviewRetakePractice } from "./retake-practice";
import { takeAgentTracePractice } from "@/lib/agent-trace-practice-transfer";
import type { AgentTraceAnswers } from "@/lib/agent-evaluation-cases";
import type { RagWorksheetCheckpoint } from "@/modules/learning/rag-benchmark";
import { Fragment, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Mic, Sparkles, BookOpen, CheckCircle2, Clock3, RotateCcw, Trash2 } from "lucide-react";
import { msg, useI18n, useLocaleChange } from "@/lib/i18n";
import { PageHeading } from "../ui/page-heading";
import { ObsoleteInterviewRequest, useInterviewOwnerScope } from "./use-owner-scope";
import { ApplicationError } from "@/modules/platform/errors";
import { applicationSchema } from "@/modules/applications/model";
import { applicationStudyHref } from "@/modules/learning/role-study-link";
import { courseLessons } from "@/modules/learning/course-lessons";
import { skillIdSchema } from "@/modules/skills/model";
import { careerDailyHref, dailyMinutesFromSearch } from "@/modules/outcomes/daily-time";
import {
  interviewPracticeTaskId,
  interviewReflectionId,
  interviewReportSampleHref,
  practicePortfolioHref,
  type PracticeSource,
} from "@/modules/interview/practice-portfolio";
import { offlineInterviewReport } from "@/modules/interview/offline-report";
import { questions, sessionQuestions } from "@/modules/interview/questions";
import {
  interviewRoleContextLimit,
  sessionSchema,
  questionIds,
  type QuestionId,
  type InterviewSession,
  type InterviewLocale,
} from "@/modules/interview/model";
import { z } from "zod";
const checkoutReportHeading = "interview-checkout-report";
const listing = z.object({
  ownerId: z.uuid(),
  sessions: z.array(sessionSchema),
  reportEnabled: z.boolean(),
  creditCheckoutEnabled: z.boolean().default(false),
  creditCheckoutMode: interviewCreditModeSchema.optional(),
  creditWalletMode: interviewCreditModeSchema.optional(),
  creditHistoryEnabled: z.boolean().default(false),
  creditHistoryMode: interviewCreditModeSchema.optional(),
  coachingEnabled: z.boolean().default(false),
  recipients: z.array(z.string()),
});
export function InterviewWorkspace() {
  const { t, locale, fmt } = useI18n();
  const { loading: switchingLanguage } = useLocaleChange();
  const connected = process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true";
  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [session, setSession] = useState<InterviewSession | null>(null);
  const [ragCheckpoint, setRagCheckpoint] = useState<{
    sessionId: string;
    value: RagWorksheetCheckpoint;
  } | null>(null);
  const [agentTraceCheckpoint, setAgentTraceCheckpoint] = useState<{
    sessionId: string;
    value: AgentTraceAnswers;
  } | null>(null);
  const [agentTraceReturn, setAgentTraceReturn] = useState<
    (PracticeSource & { checkpoint: AgentTraceAnswers }) | null
  >(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [setup, setSetup] = useState<{
    language: InterviewLocale;
    level: InterviewSession["level"];
    hours: number;
    roleContext: string;
  }>({ language: locale, level: "mid", hours: 3, roleContext: "" });
  const { language, level, hours, roleContext } = setup;
  const initialSetup = useRef(setup);
  const savedSetup = useRef(setup);
  const setupDirty =
    language !== savedSetup.current.language ||
    level !== savedSetup.current.level ||
    hours !== savedSetup.current.hours ||
    roleContext !== savedSetup.current.roleContext;
  const changeSetup = (changes: Partial<typeof setup>) =>
    setSetup((current) => ({ ...current, ...changes }));
  const [index, setIndex] = useState(0);
  const [practiceTarget, setPracticeTarget] = useState<{
    id: string;
    returnToDailyHref?: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [reportQuota, setReportQuota] = useState<{
    kind: "allowance" | "credit";
    exhaustedAt: number;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveBlocked, setSaveBlocked] = useState(false);
  const [error, setError] = useState("");
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const ready = ownerId !== null;
  const [enabled, setEnabled] = useState(false);
  const [creditWalletMode, setCreditWalletMode] = useState<InterviewCreditMode>();
  const [checkoutReport, setCheckoutReport] = useState<{
    ownerId: string;
    mode: InterviewCreditMode;
    sessionId: string;
  } | null>(null);
  useEffect(() => {
    if (!ownerId || !creditWalletMode) return;
    const sessionId = readCheckoutReport(ownerId, creditWalletMode);
    setCheckoutReport((current) =>
      current?.ownerId === ownerId && current.mode === creditWalletMode
        ? current
        : sessionId
          ? { ownerId, mode: creditWalletMode, sessionId }
          : null,
    );
  }, [ownerId, creditWalletMode]);
  const [creditHistoryMode, setCreditHistoryMode] = useState<InterviewCreditMode>();
  const [coachingEnabled, setCoachingEnabled] = useState(false);
  const [recipients, setRecipients] = useState<string[]>([]);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [createKey, setCreateKey] = useState(() => crypto.randomUUID());
  const retakeKeys = useRef(new Map<string, string>());
  const latest = useRef({ session, answers, setupDirty });
  latest.current = { session, answers, setupDirty };
  const saved = useRef("{}");
  const inFlight = useRef<Promise<void> | null>(null);
  const deepLinkOpened = useRef(false),
    accessReady = useRef(false),
    loadGeneration = useRef(0);
  const clearPrivateState = useCallback(() => {
    loadGeneration.current++;
    accessReady.current = false;
    latest.current = { session: null, answers: {}, setupDirty: false };
    saved.current = "{}";
    inFlight.current = null;
    retakeKeys.current.clear();
    setRagCheckpoint(null);
    setAgentTraceCheckpoint(null);
    setAgentTraceReturn(null);
    deepLinkOpened.current = false;
    setSessions([]);
    setSession(null);
    setAnswers({});
    savedSetup.current = initialSetup.current;
    setSetup(initialSetup.current);
    setIndex(0);
    setPracticeTarget(null);
    setOwnerId(null);
    setEnabled(false);
    setCreditWalletMode(undefined);
    setCheckoutReport(null);
    setCreditHistoryMode(undefined);
    setCoachingEnabled(false);
    setRecipients([]);
    setDeleteConfirm(false);
    setSaveBlocked(false);
    setSaving(false);
    setGenerating(false);
    setReportQuota(null);
    setBusy(false);
    setCreateKey(crypto.randomUUID());
    setError("");
  }, []);
  const { scopeKey, request, isCurrent, invalidate, acceptOwner } =
    useInterviewOwnerScope(clearPrivateState);
  const readTrackedRole = useCallback(
    async (id: string) =>
      applicationSchema.parse(
        (
          await request(`applications/${encodeURIComponent(id)}`, {
            signal: AbortSignal.timeout(15000),
          })
        ).data,
      ),
    [request],
  );
  const failed = useCallback(
    (err: unknown) => {
      if (!isCurrent() || err instanceof ObsoleteInterviewRequest) return;
      if (
        err instanceof ApplicationError &&
        ([401, 404].includes(err.status) ||
          ["RF_FORBIDDEN", "RF_INVITATION_REQUIRED"].includes(err.code))
      )
        invalidate();
      setError(
        err instanceof ApplicationError
          ? t(err.message)
          : t("The service is temporarily unavailable."),
      );
    },
    [t, invalidate, isCurrent],
  );
  const refresh = useCallback(async () => {
    if (!isCurrent()) return;
    const stamp = ++loadGeneration.current;
    try {
      const data = listing.parse((await request("interviews")).data);
      if (stamp !== loadGeneration.current || !isCurrent() || !acceptOwner(data.ownerId)) return;
      if (!accessReady.current) setError("");
      accessReady.current = true;
      setSessions(data.sessions);
      setEnabled(data.reportEnabled);
      setCreditWalletMode(
        data.creditWalletMode ??
          (data.creditCheckoutEnabled ? (data.creditCheckoutMode ?? "sandbox") : undefined),
      );
      setCreditHistoryMode(
        data.creditHistoryEnabled ? (data.creditHistoryMode ?? "sandbox") : undefined,
      );
      setCoachingEnabled(data.coachingEnabled);
      setRecipients(data.recipients);
      setOwnerId(data.ownerId);
    } catch (error) {
      if (stamp === loadGeneration.current && isCurrent()) throw error;
    }
  }, [request, isCurrent, acceptOwner]);
  useEffect(() => {
    if (!connected) return;
    const load = () => void refresh().catch(failed);
    const visible = () => {
      if (document.visibilityState === "visible") load();
    };
    load();
    window.addEventListener("focus", load);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("focus", load);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [connected, refresh, failed]);
  const open = (
    value: InterviewSession,
    focus?: QuestionId,
    reportTarget?: string,
    returnToDailyHref?: string,
  ) => {
    if (!isCurrent()) return;
    setSession(value);
    setPracticeTarget(reportTarget ? { id: reportTarget, returnToDailyHref } : null);
    setAnswers(value.answers);
    saved.current = JSON.stringify(value.answers);
    const startQuestion = focus ?? value.feedback_question_id;
    setIndex(
      Math.max(
        0,
        sessionQuestions(value).findIndex((question) => question.id === startQuestion),
      ),
    );
    setReportQuota(null);
    setDeleteConfirm(false);
    setSaveBlocked(false);
    setError("");
  };
  useEffect(() => {
    if (deepLinkOpened.current || !sessions.length) return;
    const search = new URLSearchParams(window.location.search);
    const ids = search.getAll("session");
    const focus = questionIds.find((question) => question === search.get("focus"));
    const value = ids.length === 1 ? sessions.find((item) => item.id === ids[0]) : undefined;
    deepLinkOpened.current = true;
    if (value) {
      const taskIndex = value.report?.plan.findIndex(
        (_, index) => window.location.hash === `#${interviewPracticeTaskId(index)}`,
      );
      const target =
        window.location.hash === `#${interviewReflectionId}` && value.retake_mode === "same"
          ? interviewReflectionId
          : taskIndex !== undefined && taskIndex >= 0
            ? interviewPracticeTaskId(taskIndex)
            : undefined;
      if (
        process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" &&
        value.state === "completed" &&
        taskIndex !== undefined &&
        taskIndex >= 0
      ) {
        const report = value.report;
        const task = report?.plan[taskIndex];
        const course = report?.courses.find(({ id }) => id === task?.courseId);
        if (task && practiceLessonId(task, course) === "agent-evaluation") {
          const practiceSource = { sessionId: value.id, taskIndex };
          const checkpoint = takeAgentTracePractice(practiceSource);
          if (checkpoint) setAgentTraceReturn({ ...practiceSource, checkpoint });
        }
      }
      const returnMinutes =
        value.state === "completed" && taskIndex !== undefined && taskIndex >= 0
          ? dailyMinutesFromSearch(search, "returnDailyMinutes")
          : undefined;
      open(
        value,
        focus,
        target,
        returnMinutes === undefined ? undefined : careerDailyHref(returnMinutes),
      );
    }
  }, [sessions]);
  useEffect(() => {
    if (!practiceTarget) return;
    const task = document.getElementById(practiceTarget.id);
    task?.focus({ preventScroll: true });
    task?.scrollIntoView({ block: "start" });
  }, [practiceTarget]);
  function focusPractice(index: number) {
    const id = interviewPracticeTaskId(index);
    setPracticeTarget((target) => ({
      id,
      returnToDailyHref: target?.id === id ? target.returnToDailyHref : undefined,
    }));
  }
  const flush = useCallback(async () => {
    if (!isCurrent()) return;
    if (inFlight.current) await inFlight.current;
    if (!isCurrent()) return;
    const current = latest.current;
    const encoded = JSON.stringify(current.answers);
    if (!current.session || current.session.state !== "active" || encoded === saved.current) return;
    setSaving(true);
    const work = (async () => {
      const result = sessionSchema.parse(
        (
          await request(`interviews/${current.session!.id}/answers`, {
            method: "PATCH",
            body: { expectedRevision: current.session!.revision, answers: current.answers },
          })
        ).data,
      );
      if (!isCurrent()) return;
      saved.current = encoded;
      latest.current.session = result;
      setSession(result);
      setSessions((items) => items.map((s) => (s.id === result.id ? result : s)));
    })();
    inFlight.current = work;
    try {
      await work;
      if (isCurrent()) setSaveBlocked(false);
    } catch (error) {
      if (isCurrent()) setSaveBlocked(true);
      throw error;
    } finally {
      if (inFlight.current === work) inFlight.current = null;
      if (isCurrent()) setSaving(false);
    }
  }, [request, isCurrent]);
  useEffect(() => {
    if (
      saveBlocked ||
      !session ||
      session.state !== "active" ||
      JSON.stringify(answers) === saved.current
    )
      return;
    const timer = setTimeout(() => void flush().catch(failed), 900);
    return () => clearTimeout(timer);
  }, [answers, session, saving, saveBlocked, flush, failed]);
  useEffect(() => {
    const leave = (e: BeforeUnloadEvent) => {
      if (
        latest.current.setupDirty ||
        (latest.current.session?.state === "active" &&
          JSON.stringify(latest.current.answers) !== saved.current)
      ) {
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, []);
  const work = async (action: () => Promise<void>) => {
    if (!isCurrent()) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      failed(err);
    } finally {
      if (isCurrent()) setBusy(false);
    }
  };
  const start = async (
    retake?: InterviewSession,
    retakeMode: "same" | "alternate" = "alternate",
    focus?: QuestionId,
    checkpoint?: AgentTraceAnswers,
  ) => {
    const target = retake ? null : trackedRoleTarget(location.search);
    let applicationId: string | undefined;
    if (target && ownerId) {
      try {
        const record = await readTrackedRole(target.id);
        if (matchesTrackedRole(record, target, ownerId) && record.stage !== "Closed")
          applicationId = record.id;
      } catch (error) {
        if (!(error instanceof ApplicationError && error.status === 404)) throw error;
      }
      const current = trackedRoleTarget(location.search);
      if (!isCurrent() || current?.id !== target.id || current.jobId !== target.jobId) return;
    }
    const body = {
      locale: retake?.locale ?? language,
      level: retake?.level ?? level,
      weeklyHours: retake?.weekly_hours ?? hours,
      roleContext: retake?.role_context ?? roleContext,
      ...(retake ? { retakeOf: retake.id, retakeMode } : {}),
      ...(applicationId ? { applicationId } : {}),
    };
    const requestScope = retake ? `${retake.id}:${retakeMode}` : null;
    if (requestScope && !retakeKeys.current.has(requestScope))
      retakeKeys.current.set(requestScope, crypto.randomUUID());
    const key = requestScope ? retakeKeys.current.get(requestScope)! : createKey;
    const created = sessionSchema.parse(
      (await request("interviews", { method: "POST", body, idempotencyKey: key })).data,
    );
    if (!isCurrent()) return;
    if (!retake) savedSetup.current = setup;
    if (checkpoint && created.retake_mode === "same" && created.retake_of === retake?.id) {
      setAgentTraceCheckpoint({ sessionId: created.id, value: checkpoint });
      setAgentTraceReturn(null);
    }
    open(created, focus);
    if (focus) {
      const url = new URL(window.location.href);
      url.searchParams.set("session", created.id);
      url.searchParams.set("focus", focus);
      url.hash = "";
      window.history.replaceState(null, "", url);
    }
    if (requestScope) retakeKeys.current.delete(requestScope);
    setCreateKey(crypto.randomUUID());
    await refresh();
  };
  const traceCheckpointForTask = (sessionId: string, index: number, skill?: string) =>
    skill === "evaluation" &&
    agentTraceReturn?.sessionId === sessionId &&
    agentTraceReturn.taskIndex === index
      ? agentTraceReturn.checkpoint
      : undefined;
  const finish = async () => {
    await flush();
    // Flush any edit that arrived while the previous autosave was in flight.
    await flush();
    if (!isCurrent()) return;
    const current = latest.current.session!;
    open(
      sessionSchema.parse(
        (
          await request(`interviews/${current.id}/finish`, {
            method: "POST",
            body: { expectedRevision: current.revision },
          })
        ).data,
      ),
    );
    await refresh();
  };
  const generate = async (usePurchasedCredit = false) => {
    const sessionId = latest.current.session?.id;
    if (!sessionId) return;
    const reportIsCurrent = () => isCurrent() && latest.current.session?.id === sessionId;
    setReportQuota(null);
    setGenerating(true);
    try {
      const value = sessionSchema.parse(
        (
          await request(`interviews/${sessionId}/report`, {
            method: "POST",
            body: usePurchasedCredit
              ? {
                  usePurchasedCredit: true,
                  ...(creditWalletMode === "live" && { expectedCreditMode: creditWalletMode }),
                }
              : {},
          })
        ).data,
      );
      if (!reportIsCurrent()) return;
      open(value);
      await refresh();
    } catch (error) {
      if (!reportIsCurrent()) return;
      if (error instanceof ApplicationError && error.code === "RF_QUOTA_EXCEEDED") {
        setReportQuota({ kind: usePurchasedCredit ? "credit" : "allowance", exhaustedAt: Date.now() });
        return;
      }
      throw error;
    } finally {
      if (isCurrent()) setGenerating(false);
    }
  };
  const savePractice = async (itemIndex: number, evidenceUrl: string, reviewed: boolean) => {
    if (!isCurrent()) return;
    const current = latest.current.session!;
    const updated = sessionSchema.parse(
      (
        await request(`interviews/${current.id}/practice`, {
          method: "PATCH",
          body: { expectedRevision: current.revision, index: itemIndex, evidenceUrl, reviewed },
        })
      ).data,
    );
    if (!isCurrent()) return;
    setSession(updated);
    await refresh();
  };
  const now = Date.now();
  const nextActions = nextPracticeActions(sessions, now);
  const qs = session ? sessionQuestions(session) : questions(language);
  const coach = async (kind: "questions" | "followup") => {
    await flush();
    if (!isCurrent()) return;
    const current = latest.current.session!;
    const updated = sessionSchema.parse(
      (
        await request(`interviews/${current.id}/coach`, {
          method: "POST",
          body: { expectedRevision: current.revision, kind, question: qs[index].id },
        })
      ).data,
    );
    if (!isCurrent()) return;
    setSession(updated);
    latest.current.session = updated;
    await refresh();
  };
  const q = qs[index];
  const answered = Object.values(answers).filter((a) => a.trim()).length;
  const report = session?.report;
  function withSavedReport(
    save: (fresh: NonNullable<InterviewSession["report"]>, text: string) => void,
  ) {
    if (!session) return;
    const id = session.id;
    void work(async () => {
      const current = sessionSchema.parse((await request(`interviews/${id}`)).data);
      if (!isCurrent() || latest.current.session?.id !== id || current.id !== id) return;
      const text = offlineInterviewReport(current, t);
      if (!current.report || text === null)
        throw new ApplicationError(
          "RF_CONFLICT",
          409,
          msg("This saved report could not be downloaded. Reload and try again."),
        );
      save(current.report, text);
    });
  }
  const originalCheckoutInterview =
    enabled &&
    creditWalletMode &&
    ownerId &&
    checkoutReport?.ownerId === ownerId &&
    checkoutReport.mode === creditWalletMode &&
    sessions.find(
      (item) =>
        item.id === checkoutReport.sessionId &&
        (item.state === "sealed" || item.state === "generating") &&
        item.id !== session?.id,
    );
  const reportBlocked =
    busy ||
    !enabled ||
    (session?.attempts ?? 0) >= 3 ||
    (session?.state === "generating" && Date.parse(session.lease_until ?? "") > now);
  const listedSession = session && sessions.find((item) => item.id === session.id);
  const applicationId = (listedSession ?? session)?.application_id;
  const applicationReturn = applicationId && (
    <Link className="button secondary" prefetch={false} href={applicationStudyHref(applicationId)}>
      {t("Back to tracked application")}
    </Link>
  );

  const previous = sessions.find((s) => s.id === session?.retake_of);
  const ragEvidence =
    process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" && session?.retake_mode === "same"
      ? {
          checkpoint: ragCheckpoint?.sessionId === session.id ? ragCheckpoint.value : null,
          onRead: (value: RagWorksheetCheckpoint | null) => {
            if (!isCurrent() || latest.current.session?.id !== session.id) return;
            setRagCheckpoint(value ? { sessionId: session.id, value } : null);
          },
        }
      : undefined;
  const agentEvidence =
    process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" && session?.retake_mode === "same"
      ? {
          checkpoint:
            agentTraceCheckpoint?.sessionId === session.id ? agentTraceCheckpoint.value : null,
          onRead: (value: AgentTraceAnswers | null) => {
            if (!isCurrent() || latest.current.session?.id !== session.id) return;
            setAgentTraceCheckpoint(value ? { sessionId: session.id, value } : null);
          },
        }
      : undefined;
  const dirty = JSON.stringify(answers) !== saved.current;
  useNavigationCheck(() => {
    if (!isCurrent()) return true;
    if (
      latest.current.session?.state === "active" &&
      JSON.stringify(latest.current.answers) !== saved.current
    ) {
      const warning = latest.current.setupDirty
        ? t("Interview setup and latest answers are unsaved. Leave this page?")
        : t("Your latest answers are not saved yet. Leave this page?");
      return window.confirm(warning);
    }
    return (
      !latest.current.setupDirty ||
      window.confirm(t("Your interview setup is unsaved. Leave this page?"))
    );
  });
  return (
    <Fragment key={scopeKey}>
      <PageHeading
        eyebrow={t("PRACTICE WITH PURPOSE")}
        title={t("Mock interview")}
        description={t(
          "Turn your answers into a focused practice plan. Five core questions, optional follow-ups, and evidence-linked AI feedback.",
        )}
        action={
          !session && (
            <Link className="button secondary" href={interviewReportSampleHref} prefetch={false}>
              {t("View sample feedback")}
            </Link>
          )
        }
      />
      <div className="interview-intro panel">
        <div className="interview-orb">
          <Mic size={32} />
        </div>
        <div>
          <h2>{t("Your next conversation starts here.")}</h2>
          <p>{t("AI application engineering · 15–20 minutes · text practice")}</p>
        </div>
        <span className="badge">
          <Clock3 size={14} />
          {t("Pause and return anytime")}
        </span>
      </div>
      {(!connected || (!ready && !!error)) && <InterviewWarmupLink />}
      {error && (
        <div className="notice" role="alert">
          <p>{error}</p>
          {connected && !ownerId && process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" ? (
            <Suspense fallback={<Link href="/account/">{t("Account & privacy")}</Link>}>
              <InterviewSignInLink />
            </Suspense>
          ) : (
            <Link href="/account/">{t("Account & privacy")}</Link>
          )}{" "}
          <button className="button secondary" onClick={() => void work(refresh)}>
            {t("Reload")}
          </button>
        </div>
      )}
      {!session && enabled && ownerId && creditWalletMode !== "sandbox" && (
        <ReportBudget
          key={ownerId + creditWalletMode}
          ownerId={ownerId}
          live={creditWalletMode === "live"}
          scope={{ request, isCurrent }}
        />
      )}
      {creditHistoryMode && ownerId && (
        <InterviewCreditHistory
          key={`${ownerId}:${creditHistoryMode}`}
          ownerId={ownerId}
          mode={creditHistoryMode}
          scope={{ request, isCurrent }}
        />
      )}
      {originalCheckoutInterview && (
        <div className="notice">
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={() =>
              void work(async () => {
                await flush();
                await flush();
                if (!isCurrent()) return;
                open(originalCheckoutInterview, undefined, checkoutReportHeading);
                const url = new URL(window.location.href);
                url.search = new URLSearchParams({
                  session: originalCheckoutInterview.id,
                }).toString();
                url.hash = "";
                window.history.replaceState(null, "", url);
              })
            }
          >
            {creditWalletMode === "sandbox"
              ? t("Return to the interview from test checkout")
              : t("Return to the interview from checkout")}
          </button>
        </div>
      )}
      {!session && sessions.length > 0 && <InterviewGrowth sessions={sessions} onOpen={open} />}
      {!connected && (
        <div className="notice">
          <h2>{t("Explore the interview questions")}</h2>
          <p>
            {t(
              "Private interviews and AI reports require a configured sign-in service. This preview does not save answers or generate a report.",
            )}
          </p>
          <Link href="/account/">{t("Account & privacy")}</Link>
        </div>
      )}
      {connected && !ready && !error && <p role="status">{t("Loading interviews…")}</p>}
      {!session && nextActions.length > 0 && (
        <section className="panel interview-next-actions">
          <h2>{t("Your next three practice actions")}</h2>
          <p>{t("A focused queue from your saved interviews and due practice reviews.")}</p>
          {nextActions.map((action) => (
            <button
              className="interview-history-item"
              key={`${action.session.id}:${action.index ?? action.kind}`}
              onClick={() =>
                open(
                  action.session,
                  undefined,
                  action.index === undefined ? undefined : interviewPracticeTaskId(action.index),
                )
              }
            >
              <strong>
                {action.kind === "continue"
                  ? t("Continue practice")
                  : action.kind === "report"
                    ? t("Generate feedback")
                    : t("Review a practice task")}
              </strong>
              <span>
                {action.kind === "practice"
                  ? action.item.practice
                  : fmt.date(action.session.created_at)}
              </span>
            </button>
          ))}
        </section>
      )}
      {!session && (
        <section className="panel interview-setup">
          <div className="section-heading">
            <div>
              <p className="eyebrow">{t("MAKE IT YOURS")}</p>
              <h2>{t("Prepare your practice")}</h2>
            </div>
            <Sparkles size={24} />
          </div>
          <div className="interview-fields">
            <label>
              {t("Interview language")}
              <select
                value={language}
                disabled={busy}
                onChange={(e) => changeSetup({ language: e.target.value as InterviewLocale })}
              >
                <option value="en">English</option>
                <option value="zh-TW">繁體中文</option>
                <option value="ja">日本語</option>
              </select>
            </label>
            <label>
              {t("Experience level")}
              <select
                disabled={busy}
                value={level}
                onChange={(e) => changeSetup({ level: e.target.value as typeof level })}
              >
                <option value="junior">{t("Junior")}</option>
                <option value="mid">{t("Mid-level")}</option>
                <option value="senior">{t("Senior")}</option>
              </select>
            </label>
            <label>
              {t("Weekly practice hours")}
              <input
                type="number"
                min="1"
                max="10"
                step="0.5"
                value={hours}
                disabled={busy}
                onChange={(e) => changeSetup({ hours: Number(e.target.value) })}
              />
            </label>
          </div>
          {connected && ready && ownerId && process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" && (
            <Suspense fallback={null}>
              <InterviewCareerOffer
                language={language}
                current={roleContext}
                disabled={busy}
                onApply={(text) => {
                  if (isCurrent()) changeSetup({ roleContext: text });
                }}
              />
            </Suspense>
          )}
          {connected && process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" && (
            <InterviewRoleOffer
              disabled={busy || !ready}
              onApply={(context) => {
                if (
                  roleContext &&
                  roleContext !== context &&
                  !window.confirm(
                    t("Replace the current interview context with these requirements?"),
                  )
                )
                  return false;
                changeSetup({ roleContext: context });
                return true;
              }}
            />
          )}
          {connected && (
            <Suspense fallback={null}>
              <InterviewTrackedRoleOffer
                ownerId={ownerId}
                unavailable={!ready && !!error}
                disabled={busy || !ready}
                readApplication={readTrackedRole}
                onApply={(context) => {
                  if (!isCurrent() || !ready) return false;
                  if (
                    roleContext &&
                    roleContext !== context &&
                    !window.confirm(t("Replace the current interview context with this role?"))
                  )
                    return false;
                  changeSetup({ roleContext: context });
                  return true;
                }}
              />
            </Suspense>
          )}
          <label>
            {t("Target role or job description (optional)")}
            <textarea
              aria-label={t("Target role or job description (optional)")}
              rows={4}
              maxLength={interviewRoleContextLimit}
              value={roleContext}
              disabled={busy}
              onChange={(event) => changeSetup({ roleContext: event.target.value })}
            />
          </label>
          <p className="muted">
            {t(
              "Paste public role requirements to tailor feedback. Remove personal and confidential information.",
            )}
          </p>
          <p>
            {t(
              "Only your submitted answers are analyzed. Skip questions freely; missing evidence is never scored as zero.",
            )}
          </p>
          <button
            className="button primary"
            disabled={!connected || !ready || busy || hours < 1 || hours > 10}
            onClick={() => void work(() => start())}
          >
            {busy ? t("Starting…") : t("Start practice")}
          </button>
          <div className="interview-preview">
            {qs.map((item, i) => (
              <article key={item.id}>
                <span className="interview-step">{i + 1}</span>
                <p>{item.prompt}</p>
              </article>
            ))}
          </div>
        </section>
      )}
      {session && (
        <div className="interview-grid">
          <aside className="panel interview-outline">
            <h2>{t("Your conversation")}</h2>
            {!report && applicationReturn}
            <p>
              {t("{count} answers saved", {
                count: Object.values(session.answers).filter(Boolean).length,
              })}
            </p>
            <nav aria-label={t("Interview questions")}>
              {qs.map((item, i) => (
                <button
                  key={item.id}
                  className={`interview-question-tab ${i === index ? "selected" : ""}`}
                  aria-current={i === index ? "step" : undefined}
                  onClick={() => setIndex(i)}
                >
                  <span>{i + 1}</span>
                  <span>{item.prompt}</span>
                  {answers[item.id] && <CheckCircle2 size={16} />}
                </button>
              ))}
            </nav>
            <p className="muted">
              {t(
                "Keep personal contact details and confidential employer information out of your answers.",
              )}
            </p>
            <button
              className="button secondary"
              disabled={busy || saving || dirty}
              onClick={() => {
                setSession(null);
                setPracticeTarget(null);
                setAnswers({});
              }}
            >
              {t("Interview history")}
            </button>
          </aside>
          <section className="panel interview-conversation" aria-busy={busy}>
            <p className="eyebrow">{t("QUESTION {number} OF 5", { number: index + 1 })}</p>
            <h2>{q.prompt}</h2>
            {session.feedback_ref && (
              <p className="notice">
                {t(
                  "One question is pinned from your recorded notes; other prompts are practice questions.",
                )}{" "}
                {session.feedback_origin === "real"
                  ? t("Actual interview (my notes)")
                  : t("Practice or self-reflection")}{" "}
                <Link href={`/feedback/?record=${session.feedback_ref}`}>
                  {t("Open recorded interview notes")}
                </Link>
                {q.id === session.feedback_question_id && (
                  <strong> {t("Recorded question")}</strong>
                )}
              </p>
            )}
            <p className="badge">
              {t("Question set {number}", { number: (session.question_form ?? 0) + 1 })}
            </p>
            {session.retake_mode === "alternate" && (
              <p className="muted">
                {t(
                  "These questions cover the same skill areas with different scenarios. Difficulty varies; use the comparison to reflect on your reasoning.",
                )}
              </p>
            )}
            {previous && (
              <InterviewRetakePractice
                previous={previous}
                current={session}
                questionId={q.id}
                ragEvidence={ragEvidence}
                agentEvidence={agentEvidence}
              />
            )}
            {session.role_context && (
              <details>
                <summary>{t("Target role context")}</summary>
                <p className="interview-transcript">{session.role_context}</p>
                <p>
                  {t(
                    "Relate your answer to this role where relevant. The job description is context, not evidence of your experience.",
                  )}
                </p>
              </details>
            )}
            {session.state === "active" && coachingEnabled && (
              <div className="notice">
                <p>
                  {t(
                    "AI coaching uses one interview allowance per request. Review consent before sending.",
                  )}
                </p>
                <Link href="/account/">{t("Review interview consent and allowance")}</Link>
                {session.role_context.trim().length >= 12 &&
                  !session.feedback_ref &&
                  Object.keys(session.answers).length === 0 &&
                  Object.keys(session.custom_questions).length === 0 && (
                    <button
                      className="button secondary"
                      disabled={busy || saving || dirty}
                      onClick={() => void work(() => coach("questions"))}
                    >
                      {t("Create questions for this role")}
                    </button>
                  )}
                {!session.coaching[q.id] &&
                  !answers[`${q.id}-followup`] &&
                  (answers[q.id]?.trim().length ?? 0) >= 4 && (
                    <button
                      className="button secondary"
                      disabled={busy || saving}
                      onClick={() => void work(() => coach("followup"))}
                    >
                      {busy ? t("Analyzing your answers…") : t("Ask an answer-specific follow-up")}
                    </button>
                  )}
              </div>
            )}
            {session.state === "active" ? (
              <>
                <label className="sr-only" htmlFor="interview-answer">
                  {t("Your answer")}
                </label>
                <textarea
                  disabled={busy}
                  id="interview-answer"
                  maxLength={4000}
                  rows={9}
                  value={answers[q.id] ?? ""}
                  onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                  placeholder={t("Describe your reasoning, tradeoffs and a concrete example…")}
                />
                <div className="interview-save" role="status">
                  <span>
                    {saving ? t("Saving…") : dirty ? t("Unsaved changes") : t("All answers saved")}
                  </span>
                  <span>{(answers[q.id] ?? "").length}/4000</span>
                </div>
                {saveBlocked && (
                  <div className="notice" role="alert">
                    <p>
                      {t(
                        "Autosave is paused. Your edits are still here. Save a copy before loading a newer version.",
                      )}
                    </p>
                    <button
                      className="button secondary"
                      disabled={busy}
                      onClick={() => void work(flush)}
                    >
                      {t("Retry saving answers")}
                    </button>
                    <button
                      className="button secondary"
                      onClick={() => {
                        const url = URL.createObjectURL(
                          new Blob([JSON.stringify({ sessionId: session.id, answers }, null, 2)], {
                            type: "application/json",
                          }),
                        );
                        const anchor = document.createElement("a");
                        anchor.href = url;
                        anchor.download = "interview-draft.json";
                        anchor.click();
                        setTimeout(() => URL.revokeObjectURL(url), 1000);
                      }}
                    >
                      {t("Download unsaved answers")}
                    </button>
                    <details>
                      <summary>{t("Load the latest saved version")}</summary>
                      <p>
                        {t(
                          "This replaces the edits on this page with the saved version. Download your draft first if you need it.",
                        )}
                      </p>
                      <button
                        className="button secondary"
                        disabled={busy}
                        onClick={() =>
                          void work(async () =>
                            open(
                              sessionSchema.parse((await request(`interviews/${session.id}`)).data),
                            ),
                          )
                        }
                      >
                        {t("Replace with saved answers")}
                      </button>
                    </details>
                  </div>
                )}
                <InterviewVoiceInput
                  key={`${session.id}:${q.id}`}
                  locale={session.locale}
                  remainingChars={Math.max(
                    0,
                    4000 - (answers[q.id]?.length ?? 0) - (answers[q.id] ? 1 : 0),
                  )}
                  disabled={busy}
                  onInsert={(text) =>
                    setAnswers((current) => ({
                      ...current,
                      [q.id]: [current[q.id], text].filter(Boolean).join("\n").slice(0, 4000),
                    }))
                  }
                />
                <details key={q.id}>
                  <summary>{t("Optional follow-up")}</summary>
                  {session.coaching[q.id] && (
                    <div className="interview-coach">
                      <h3>{t("Answer coach")}</h3>
                      <blockquote>{session.coaching[q.id].quote}</blockquote>
                      <p>{session.coaching[q.id].hint}</p>
                      <p className="muted">
                        {t("Use your own experience. Clearly label hypothetical examples.")}
                      </p>
                    </div>
                  )}
                  <label htmlFor="interview-followup">{q.followup}</label>
                  <textarea
                    disabled={busy}
                    id="interview-followup"
                    rows={5}
                    maxLength={4000}
                    value={answers[`${q.id}-followup`] ?? ""}
                    onChange={(e) =>
                      setAnswers((a) => ({ ...a, [`${q.id}-followup`]: e.target.value }))
                    }
                  />
                </details>
                <div className="interview-actions">
                  <button
                    className="button secondary"
                    disabled={busy}
                    onClick={() =>
                      void work(async () => {
                        await flush();
                        setIndex((i) => (i + 1) % 5);
                      })
                    }
                  >
                    {t("Save and next question")}
                  </button>
                  <button
                    className="button primary"
                    disabled={busy || !answered}
                    onClick={() => void work(finish)}
                  >
                    {t("Finish and review")}
                  </button>
                </div>
                <p className="muted">
                  {t(
                    "Finishing seals this transcript. You can generate feedback now or return later.",
                  )}
                </p>
              </>
            ) : (
              <>
                <p className="interview-transcript">
                  {session.answers[q.id] || t("Not enough evidence")}
                </p>
                {session.answers[`${q.id}-followup`] && (
                  <>
                    <h3>{q.followup}</h3>
                    <p className="interview-transcript">{session.answers[`${q.id}-followup`]}</p>
                  </>
                )}
                {!report && (
                  <div className="interview-report-empty">
                    <Sparkles size={28} />
                    <h3 id={checkoutReportHeading} tabIndex={-1}>
                      {t("Your transcript is ready")}
                    </h3>
                    <p>
                      {t(
                        "AI feedback uses your submitted answers and may be inaccurate. It is not a hiring prediction or a certified skill score.",
                      )}
                    </p>
                    <p>
                      {t("AI recipients")}: {recipients.join(", ") || t("Not configured")}
                    </p>
                    <div className="interview-actions">
                      <Link href="/account/">{t("Review interview consent and allowance")}</Link>
                      <Link
                        className="text-link"
                        href={interviewReportSampleHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        prefetch={false}
                      >
                        {t("View sample feedback")}
                        <span className="sr-only"> · {t("Opens in a new tab")}</span>
                      </Link>
                    </div>
                    {generating && <ReportProgress />}
                    <button
                      className="button primary"
                      disabled={reportBlocked}
                      onClick={() => void work(generate)}
                    >
                      {busy ? t("Analyzing your answers…") : t("Generate feedback")}
                    </button>
                    {reportQuota && (
                      <div className="notice">
                        <ReportAllowanceReset
                          key={reportQuota.exhaustedAt}
                          exhaustedAt={reportQuota.exhaustedAt}
                        >
                          <div role="alert">
                            <p>
                              {t(
                                "Your weekly interview allowance has been used. Your answers are saved.",
                              )}
                            </p>
                            {creditWalletMode && (
                              <p>
                                {creditWalletMode === "live"
                                  ? reportQuota.kind === "credit"
                                    ? t(
                                        "A purchased credit was unavailable. Refresh credits before trying again.",
                                      )
                                    : t(
                                        "If you have a purchased credit, choose Generate with credit backup below.",
                                      )
                                  : reportQuota.kind === "credit"
                                    ? t(
                                        "A test credit was unavailable. Refresh credits before trying again.",
                                      )
                                    : t(
                                        "If you have a test credit, choose Generate with credit backup below. Test checkout opens only when you select it.",
                                      )}
                              </p>
                            )}
                          </div>
                        </ReportAllowanceReset>
                        <Link
                          className="text-link"
                          href="/warmup/"
                          prefetch={false}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {t("Open interview warm-up")}
                          <span className="sr-only"> · {t("Opens in a new tab")}</span>
                        </Link>
                      </div>
                    )}
                    {enabled && creditWalletMode && ownerId && (
                      <InterviewCreditWallet
                        key={`${ownerId}:${creditWalletMode}:${session.id}`}
                        ownerId={ownerId}
                        mode={creditWalletMode}
                        sessionId={session.id}
                        scope={{ request, isCurrent }}
                        busy={reportBlocked}
                        onCheckoutLinked={(sessionId) =>
                          setCheckoutReport({ ownerId, mode: creditWalletMode, sessionId })
                        }
                        onUseCredit={() => void work(() => generate(true))}
                      />
                    )}
                    {!enabled && (
                      <p>{t("AI reporting is not configured. Your transcript remains saved.")}</p>
                    )}
                    {session.error_code && (
                      <p role="status">
                        {t(
                          "Report generation did not complete. Your answers are safe; retry when the service is available.",
                        )}
                      </p>
                    )}
                    {session.state === "generating" && (
                      <button
                        className="button secondary"
                        disabled={busy}
                        onClick={() =>
                          void work(async () =>
                            open(
                              sessionSchema.parse((await request(`interviews/${session.id}`)).data),
                            ),
                          )
                        }
                      >
                        {t("Check report status")}
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
          {report && (
            <section className="panel interview-report">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">{t("TURN INSIGHT INTO ACTION")}</p>
                  <h2>{t("Your practice report")}</h2>
                </div>
                <BookOpen size={24} />
              </div>
              <p>
                {t(
                  "Formative AI feedback, grounded in your submitted answers. Review suggestions critically; no ability score is assigned.",
                )}
              </p>
              <p className="muted">
                {report.provider} · {report.model} · {fmt.date(report.generatedAt)}
              </p>
              <InterviewNextPractice
                session={session}
                now={now}
                busy={busy}
                onFocus={focusPractice}
                onRetake={(questionId, index) => {
                  const skill = qs.find(({ id }) => id === questionId)?.skill;
                  const checkpoint = traceCheckpointForTask(session.id, index, skill);
                  void work(() => start(session, "same", questionId, checkpoint));
                }}
              />
              <button
                className="button secondary"
                disabled={busy || !!switchingLanguage}
                onClick={() =>
                  withSavedReport((_, text) =>
                    downloadFile("rolefoundry-interview-report.txt", text, "text/plain;charset=utf-8"),
                  )
                }
              >
                {t("Download practice report (TXT)")}
              </button>
              <p className="muted">
                {t(
                  "Downloads the saved feedback, quoted excerpts, practice plan and course links. Original content keeps its language. Review personal details before sharing; downloaded copies cannot be revoked.",
                )}
              </p>
              {applicationReturn}
              {previous?.report && session.retake_mode === "same" && (
                <InterviewRetakeReflection
                  key={session.id}
                  previous={previous}
                  current={session}
                  ragEvidence={ragEvidence}
                  agentEvidence={agentEvidence}
                />
              )}
              {report.feedback.reviews.map((review) => {
                const followingUp = review.answerRef.endsWith("-followup");
                const question = qs.find(
                  (item) => item.id === review.answerRef.replace(/-followup$/, ""),
                );
                const study = reportStudyForAnswer(report, review.answerRef);
                const taskIndex =
                  study?.index ??
                  report.plan.findIndex((item) => item.answerRef === review.answerRef);
                return (
                  <article className="interview-feedback" key={review.answerRef}>
                    <h3>{followingUp ? question?.followup : question?.prompt}</h3>
                    <blockquote>{review.quote}</blockquote>
                    {review.strength && (
                      <p>
                        <strong>{t("Observed strength")}</strong>
                        <br />
                        {review.strength}
                      </p>
                    )}
                    {review.improvement && (
                      <p>
                        <strong>{t("What to strengthen")}</strong>
                        <br />
                        {review.improvement}
                      </p>
                    )}
                    {review.practice && (
                      <p>
                        <strong>{t("Try this next")}</strong>
                        <br />
                        {review.practice}
                      </p>
                    )}
                    {study && (
                      <p>
                        <strong>{t("Study recommended for this answer")}</strong>
                        <br />
                        {study.course.title}
                        {study.lesson && (
                          <>
                            {" "}
                            · <span lang="en">{study.lesson.title}</span>
                          </>
                        )}
                        {" · "}
                        {t("{minutes} minutes", { minutes: study.minutes })}
                      </p>
                    )}
                    {taskIndex >= 0 && (
                      <button
                        type="button"
                        className="button secondary"
                        onClick={() => focusPractice(taskIndex)}
                      >
                        {t("Open the practice for this answer")}
                      </button>
                    )}
                  </article>
                );
              })}
              <h3>{t("Coverage and limits")}</h3>
              <ul>
                {qs
                  .filter((item) => (session.answers[item.id]?.trim().length ?? 0) < 4)
                  .map((item) => (
                    <li key={item.id}>
                      {item.prompt} — {t("Not enough evidence")}
                    </li>
                  ))}
              </ul>
              <h3>{t("Your next two weeks")}</h3>
              <p>
                {report.plan.some((item) => item.studyMinutes)
                  ? t("Study and hands-on practice both count toward your weekly budget.")
                  : t(
                      "Practice time includes resource exploration, not a promise to complete an entire course.",
                    )}
              </p>
              <p className="muted">
                {t(
                  "Evidence links stay private. Review reminders follow a 1, 3, 7, then 14 day schedule; they are practice prompts, not ability scores.",
                )}
              </p>
              <InterviewPlanCalendar
                key={`calendar:${session.id}`}
                report={report}
                busy={busy}
                withSavedReport={withSavedReport}
              />
              {report.plan.map((item, i) => {
                const course = report.courses.find((entry) => entry.id === item.courseId);
                const progress = session.practice[String(i)];
                const question = qs.find(
                  (question) => question.id === item.answerRef.replace(/-followup$/, ""),
                );
                const skill = skillIdSchema.safeParse(question?.skill).data;
                const traceCheckpoint = traceCheckpointForTask(session.id, i, question?.skill);
                return (
                  <InterviewPracticeTask
                    key={`${session.id}:${i}:${session.revision}`}
                    id={interviewPracticeTaskId(i)}
                    practiceSource={{ sessionId: session.id, taskIndex: i }}
                    returnToDailyHref={
                      practiceTarget?.id === interviewPracticeTaskId(i)
                        ? practiceTarget.returnToDailyHref
                        : undefined
                    }
                    item={item}
                    skill={process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" ? skill : undefined}
                    roleStudyHref={
                      process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" &&
                      applicationId &&
                      (item.lesson || skill)
                        ? applicationStudyHref(
                            applicationId,
                            item.lesson ? courseLessons[item.lesson].skill : skill,
                          )
                        : undefined
                    }
                    course={course}
                    portfolioHref={
                      course && progress?.evidenceUrl
                        ? practicePortfolioHref(session.id, i)
                        : undefined
                    }
                    hasTraceCheckpoint={Boolean(traceCheckpoint)}
                    onRetake={
                      question
                        ? () =>
                            void work(() => start(session, "same", question.id, traceCheckpoint))
                        : undefined
                    }
                    progress={progress}
                    busy={busy}
                    onSave={(url, reviewed) => void work(() => savePractice(i, url, reviewed))}
                  />
                );
              })}
              <h3>{t("Resources for your gaps")}</h3>
              {report.courseCoverage === "limited" && (
                <p className="muted">
                  {t("Only part of the reviewed course catalog was available for this report.")}
                </p>
              )}
              {report.courseCoverage === "unavailable" && (
                <p className="muted">
                  {t(
                    "The course catalog could not be checked. Your practice tasks are still available.",
                  )}
                </p>
              )}
              {report.courses.length ? (
                report.courses.map((course) => (
                  <article className="interview-course" key={course.id}>
                    <a href={course.url} target="_blank" rel="noreferrer">
                      {course.title}
                    </a>
                    <p>
                      {t("Supports your {skill} practice", { skill: course.skill })} ·{" "}
                      {course.language ?? t("Language unknown")}
                      {course.fit && <> · {t(course.fit.difficulty)}</>}
                    </p>
                    {course.fit && (
                      <p className="muted">
                        {course.minutes === null
                          ? t("Full course duration unknown")
                          : t(
                              course.fit.durationBasis === "official"
                                ? msg("Full course: {minutes} minutes")
                                : msg("Estimated full course: {minutes} minutes"),
                              { minutes: course.minutes },
                            )}
                      </p>
                    )}
                    <small>
                      {t(
                        "Course availability, teaching language and pricing are controlled by the provider.",
                      )}
                    </small>
                    {process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" && (
                      <InterviewCourseShortlist key={course.versionId} course={course} />
                    )}
                  </article>
                ))
              ) : report.courseCoverage !== "complete" &&
                report.courseCoverage !== undefined ? null : (
                <p>
                  {t(
                    "No matching published DeepLearning.AI resource is available yet. Use the original practice tasks above.",
                  )}
                </p>
              )}
              {previous?.report && session.retake_mode !== "same" && (
                <div className="notice">
                  <h3>{t("Retake reflection")}</h3>
                  <p>
                    {t(
                      "Compare the two transcripts and suggestions. Differences in coverage are not a measured improvement in ability.",
                    )}
                  </p>
                  <p>
                    {t("Previous answers: {before}. Current answers: {after}.", {
                      before: previous.report.feedback.reviews.length,
                      after: report.feedback.reviews.length,
                    })}
                  </p>
                </div>
              )}
              <button
                className="button primary"
                disabled={busy}
                onClick={() => void work(() => start(session))}
              >
                <RotateCcw size={16} />
                {t("Practice again")}
              </button>
              <p className="muted">
                {t(
                  "Practice again starts a different question set and keeps your language, level and target role.",
                )}
              </p>
              <button
                className="button secondary"
                disabled={busy}
                onClick={() => void work(() => start(session, "same"))}
              >
                {t("Repeat core questions")}
              </button>
            </section>
          )}
          <div className="interview-delete">
            {deleteConfirm ? (
              <>
                <p>{t("Delete this transcript and report permanently?")}</p>
                <button
                  className="button danger"
                  disabled={busy}
                  onClick={() =>
                    void work(async () => {
                      await request(`interviews/${session.id}`, { method: "DELETE" });
                      if (!isCurrent()) return;
                      setRagCheckpoint((checkpoint) =>
                        checkpoint?.sessionId === session.id ? null : checkpoint,
                      );
                      setSession(null);
                      setPracticeTarget(null);
                      setAnswers({});
                      await refresh();
                    })
                  }
                >
                  {t("Delete interview")}
                </button>
                <button className="button secondary" onClick={() => setDeleteConfirm(false)}>
                  {t("Cancel")}
                </button>
              </>
            ) : (
              <button
                className="button secondary"
                disabled={busy || saving}
                onClick={() => setDeleteConfirm(true)}
              >
                <Trash2 size={16} />
                {t("Delete interview")}
              </button>
            )}
          </div>
        </div>
      )}
      {!session && sessions.length > 0 && (
        <section className="panel">
          <h2>{t("Interview history")}</h2>
          <div className="interview-history">
            {sessions.map((item) => (
              <button
                key={item.id}
                className="interview-history-item"
                disabled={busy}
                onClick={() => open(item)}
              >
                <strong>{t("AI application engineering")}</strong>
                <span>
                  {item.locale} · {fmt.date(item.created_at)} ·{" "}
                  {item.report ? t("Report ready") : t("Continue practice")}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </Fragment>
  );
}
