"use client";
import { usePracticeReturnHash } from "../ui/use-practice-return-hash";
import { careerPaths, type CareerPathId } from "@/lib/career-paths";
import { careerInterviewHref } from "@/modules/jobs/career-interview";
import { exerciseDraftKey, type RevisionExercise } from "./revision-exercise";
import { EarlierAnswer, WarmupRevision, type RevisionTarget } from "./warmup-revision";
import { practiceFileWarmup, type PracticeFile } from "@/modules/outcomes/portable-review";
import { PersonalQuestionStudy } from "./personal-question-study";
import { PersonalQuestion } from "./personal-question";
import { AudiencePractice } from "./audience-practice";
import type { AudienceNotes } from "@/modules/interview/audience-practice";
import { CareerReview } from "./career-review";
import { careerWarmup } from "@/lib/career-warmup";
import { courseFollowUp } from "@/lib/course-follow-up";
import { useSearchParams } from "next/navigation";
import { downloadFile } from "@/lib/download-file";
import { agentTraceEvidence, agentTraceWarmupAnswers } from "@/lib/agent-evaluation-cases";
import {
  llmRegressionEvidence,
  llmRegressionPrompt,
  llmRegressionWarmupMode,
} from "@/lib/llm-regression-work";
import { recommendationAnswer, rankingEvidence } from "@/lib/recommendation-work";
import { monitoringEvidence, monitoringWarmupChoices } from "@/lib/ml-monitoring-work";
import { replayEvidence, replayWarmupChoice } from "@/lib/pipeline-replay-work";
import { GuardedLink as Link, useNavigationCheck } from "../ui/navigation-guard";
import { Suspense, useEffect, useRef, useState } from "react";
import { msg, useI18n, useLocaleChange } from "@/lib/i18n";
import "./warmup.css";
import { useWarmupPublicCourse, WarmupRoleContext, type WarmupRole } from "./warmup-role";
import { WarmupShortlistRehearsal } from "./warmup-shortlist-rehearsal";
import { WorkSampleTalkingPoints } from "./work-sample-talking-points";
import { useWarmupTrackedRole, WarmupTrackedRole } from "./warmup-tracked-role";
import { serializeWarmupDraft } from "@/modules/outcomes/portable-warmup";
import { warmupPracticeReturnHref } from "@/modules/interview/practice-portfolio";
import { projectPracticeReturnHref } from "@/modules/outcomes/projects";
import { workSamplePortfolioHref } from "@/modules/outcomes/work-sample-portfolio";
import { requirementExerciseHref, requirementTargetJobId } from "@/modules/jobs/requirement-focus";
import { localizedCourseText } from "@/modules/learning/model";
import { lessonPractice, lessonPracticeCriteria } from "@/lib/course-lesson-practice";
import { courseLessons } from "@/modules/learning/course-lessons";
import { courseWorkSamples } from "@/modules/learning/course-work-samples";
import { workSampleCopy } from "@/lib/course-work-sample-copy";
import { WarmupCourseExercise, warmupResources } from "./warmup-resources";
import { PracticeChecklist } from "../jobs/practice-checklist";
import { WarmupResumeLine, type ResumeLineDraft } from "./warmup-resume-line";
import { VoiceRehearsal, type VoiceRehearsalHandle } from "./voice-rehearsal";
import { LlmRegressionLocalResults } from "../learning/llm-regression-local-results";

const questions = [
  msg(
    "Describe a project where your own contribution changed the outcome. What did you do, and what evidence supports the result?",
  ),
  msg(
    "Explain a technical trade-off you made. Which alternatives did you consider, what constraints mattered, and how did you check the decision?",
  ),
  msg(
    "Describe a setback in your work. How did you diagnose it, what did you change, and what would you do differently now?",
  ),
] as const;
const requirementQuestions = [
  msg(
    "What have you done that demonstrates this requirement? Describe your contribution and one result you can support.",
  ),
  msg(
    "What trade-off did you make in work related to this requirement? Explain the constraint, your decision, and how you checked it.",
  ),
  msg(
    "If this requirement is new to you, what small exercise would demonstrate it? Name an observable result and one limitation.",
  ),
] as const;
const fields = [
  {
    key: "context",
    label: msg("Context and constraints"),
    hint: msg("What was the goal, your role and the constraint that mattered?"),
  },
  {
    key: "action",
    label: msg("Your own actions and reasoning"),
    hint: msg(
      "Separate your contribution from the team's work. Explain why you chose this approach.",
    ),
  },
  {
    key: "evidence",
    label: msg("Outcome and supporting evidence"),
    hint: msg(
      "Use only results you can explain. If a number is unavailable, describe an observable outcome or what remains unknown.",
    ),
  },
  {
    key: "next",
    label: msg("One improvement for the next attempt"),
    hint: msg("Name a specific detail to clarify, evidence to collect or explanation to rehearse."),
  },
] as const;
const checks = [
  msg("I explained my own contribution clearly."),
  msg("I connected my decision to a real constraint or alternative."),
  msg("I can support the outcome without inventing facts or numbers."),
  msg("I chose a concrete improvement for my next attempt."),
] as const;
const courseHints = {
  context: msg("Name what you set out to test and describe the setup or constraints."),
  action: msg("Explain what you built or changed and how you tested it."),
  evidence: msg("Record an observed result and one limitation of your test."),
  next: msg("Choose one change you would test next and explain why."),
};
type RoleDraftScope = {
  jobId: string;
  versionId: string;
  requirement: number;
  question: string;
  courseTitle?: string;
};
type Draft = Record<(typeof fields)[number]["key"], string> & {
  checked: number[];
  scope?: RoleDraftScope;
  previous?: PracticeFile;
  personal?: string;
  audience?: AudienceNotes;
  resumeLine?: ResumeLineDraft;
  imported?: "practice" | "simulation";
};
const empty = (): Draft => ({
  context: "",
  action: "",
  evidence: "",
  next: "",
  checked: [],
  previous: undefined,
  resumeLine: undefined,
  audience: undefined,
  imported: undefined,
});
const fieldLimit = 4000;

function presetKey(index: number, path?: CareerPathId) {
  return path ? `career:${path}:${index}` : String(index);
}

export function InterviewWarmup() {
  return (
    <Suspense
      fallback={
        <div className="interview-warmup">
          <WarmupIntro />
        </div>
      }
    >
      <WarmupPractice />
    </Suspense>
  );
}

function WarmupIntro() {
  const { t } = useI18n();
  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">{t("PRACTICE BEFORE YOU APPLY")}</p>
          <h1>{t("Interview warm-up")}</h1>
          <p className="page-description">
            {t("Turn one experience into a clearer interview answer. No account required.")}
          </p>
        </div>
      </header>
      <p className="notice">
        {t(
          "Answers stay in this open page and are not sent to AI or saved automatically. Download before reloading or leaving. Avoid confidential details.",
        )}
      </p>
    </>
  );
}

function warmupSimulation(
  params: Pick<URLSearchParams, "getAll">,
  regression: ReturnType<typeof llmRegressionWarmupMode>,
  t: ReturnType<typeof useI18n>["t"],
  number: ReturnType<typeof useI18n>["fmt"]["number"],
) {
  if (regression === "local") return null;
  if (regression)
    return {
      preview: msg("Preview simulated LLM regression results"),
      evidence: llmRegressionEvidence(regression, t, number),
    };
  const traces = agentTraceWarmupAnswers(params);
  if (traces)
    return {
      preview: msg("Preview simulated agent trace results"),
      evidence: agentTraceEvidence(traces, t, number),
    };
  const replay = replayWarmupChoice(params);
  if (replay)
    return {
      preview: msg("Preview simulated replay results"),
      evidence: replayEvidence(replay, t, number),
    };
  const ranking = recommendationAnswer(params);
  if (ranking)
    return {
      preview: msg("Preview simulated recommendation results"),
      evidence: rankingEvidence(ranking, t),
    };
  const rollout = monitoringWarmupChoices(params);
  if (rollout)
    return {
      preview: msg("Preview simulated rollout results"),
      evidence: monitoringEvidence(rollout, t, number),
    };
  return null;
}

function WarmupPractice() {
  const { t, locale, fmt, setLocale } = useI18n();
  const { loading: switching, failed: languageFailed } = useLocaleChange();
  const params = useSearchParams();
  // Public guides and decision reports open a new tab. Apply the fragment language
  // only to its intended target without changing the saved browser preference.
  const courseId = params.get("course");
  const practiceJob = !courseId && params.size === 3 && requirementTargetJobId(params);
  useEffect(() => {
    if (!courseId && !practiceJob) return;
    const prefix = courseId ? "#course-" : "#practice-";
    const language = (["en", "zh-TW", "ja"] as const).find(
      (key) => window.location.hash === prefix + key,
    );
    if (language) setLocale(language, { remember: false });
  }, [courseId, practiceJob, setLocale]);
  const regression = llmRegressionWarmupMode(params);
  const simulation = warmupSimulation(params, regression, t, fmt.number);
  const linkedCourse = useWarmupPublicCourse();
  const [reopened, setReopened] = useState<{ search: string; exercise: RevisionExercise } | null>(
    null,
  );
  const [recentExercises, setRecentExercises] = useState<Record<string, RevisionExercise>>({});
  const localExercise = reopened?.search === params.toString() ? reopened.exercise : undefined;
  const publicCourse = localExercise
    ? { ...localExercise, status: "ready" as const, jobLocation: undefined }
    : linkedCourse;
  const tracked = useWarmupTrackedRole();
  const trackedOwner = tracked.current?.role?.ownerId;
  const [trackedRequirement, setTrackedRequirement] = useState<{
    applicationId: string;
    ownerId: string;
    text: string;
  } | null>(null);
  const requirementSource = useRef(trackedRequirement);
  requirementSource.current = trackedRequirement;
  useEffect(() => {
    setTrackedRequirement((previous) =>
      previous &&
      (previous.applicationId !== tracked.id ||
        tracked.current?.role === null ||
        (trackedOwner && previous.ownerId !== trackedOwner))
        ? null
        : previous,
    );
  }, [tracked.id, tracked.current?.role, trackedOwner]);
  const returnHash = usePracticeReturnHash();
  const returnToPractice = warmupPracticeReturnHref(returnHash);
  const returnToProject = projectPracticeReturnHref(returnHash);
  const [transferError, setTransferError] = useState("");
  const [copiedDraft, setCopiedDraft] = useState<Draft | null>(null);
  const [questionIndices, setQuestionIndices] = useState<Record<string, number>>({}),
    [drafts, setDrafts] = useState<Record<string, Draft>>({}),
    [confirmReset, setConfirmReset] = useState<string | null>(null);
  const [ownInput, setOwnInput] = useState("");
  const [ownKey, setOwnKey] = useState<string | null>(null);
  const ownSequence = useRef(0);
  const ownInputRef = useRef(ownInput);
  ownInputRef.current = ownInput;
  const [acceptedRole, setRoleContext] = useState<WarmupRole | null>(null);
  const [separateDrafts, setSeparateDrafts] = useState(false);
  const voiceControl = useRef<VoiceRehearsalHandle | null>(null);
  const draftSource = useRef(drafts),
    voiceDirty = useRef(false);
  draftSource.current = drafts;
  const hasWork = () =>
    voiceDirty.current ||
    Boolean(ownInputRef.current.trim()) ||
    Boolean(requirementSource.current?.text.trim()) ||
    Object.values(draftSource.current).some(
      (item) =>
        Boolean(item.personal) ||
        item.checked.length > 0 ||
        Boolean(item.resumeLine?.text.trim()) ||
        Boolean(item.audience) ||
        fields.some(({ key }) => item[key].trim()),
    );
  useNavigationCheck(() => {
    if (!hasWork()) return true;
    voiceControl.current?.stop();
    return window.confirm(
      t(
        "Leave this warm-up? Answers and recordings in this page will be cleared. Download anything you want to keep first.",
      ),
    );
  });
  useEffect(() => {
    const leave = (event: BeforeUnloadEvent) => {
      if (!hasWork()) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, []);
  const focusedCourse = publicCourse.status === "ready" ? publicCourse.course : null;
  const roleContext = focusedCourse ? null : acceptedRole;
  const courseText = focusedCourse && localizedCourseText(focusedCourse, locale);
  const course = focusedCourse ?? roleContext?.course;
  const workSample =
    publicCourse.status === "ready" ? publicCourse.workSample : roleContext?.workSample;
  const sample = workSample ? workSampleCopy[workSample] : undefined;
  const lesson =
    (workSample ? courseWorkSamples[workSample].lesson : undefined) ??
    (publicCourse.status === "ready" ? publicCourse.lesson : roleContext?.lesson);
  const roleRequirement =
    roleContext?.focus != null ? roleContext.job.requirements[roleContext.focus] : null;
  const requirementInterviewHref =
    process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" &&
    !params.has("fromApplication") &&
    roleContext?.focus != null &&
    roleContext.job.sources.some((source) => !source.isDemo)
      ? requirementExerciseHref("/interviews/", roleContext.job, roleContext.focus)
      : undefined;
  const privateRequirement =
    trackedOwner &&
    trackedRequirement?.applicationId === tracked.id &&
    trackedRequirement.ownerId === trackedOwner
      ? trackedRequirement.text
      : "";
  const focusText = privateRequirement.trim();
  // Job, course, application and simulation links retain their own questions.
  const pathChoice = careerPaths.find(({ id }) => id === params.get("path"));
  const prompt = params.get("prompt");
  const linkedPrompt =
    params.size === 2 && pathChoice && prompt && /^[1-3]$/.test(prompt) ? Number(prompt) - 1 : null;
  const standalone =
    !course &&
    !roleContext &&
    !tracked.id &&
    !focusText &&
    (params.size === 0 || (params.size === 1 && params.has("path")) || linkedPrompt !== null);
  const career = standalone ? pathChoice : undefined;
  const mockInterviewHref =
    career &&
    process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" &&
    process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true"
      ? careerInterviewHref(career.id)
      : requirementInterviewHref;
  const ownQuestions = Object.entries(drafts).flatMap(([key, item]) =>
    item.personal ? [{ key, text: item.personal }] : [],
  );
  const personal = standalone && !career ? ownQuestions.find(({ key }) => key === ownKey) : undefined;
  const family = career?.id ?? "general";
  const selected = (career ? linkedPrompt : null) ?? questionIndices[family] ?? 0;
  function chooseQuestion(index: number) {
    if (career && linkedPrompt !== null) {
      const url = new URL(window.location.href);
      url.searchParams.set("prompt", String(index + 1));
      window.history.replaceState(null, "", url);
    }
    setQuestionIndices({ ...questionIndices, [family]: index });
  }
  const guide = career && careerWarmup[career.id][selected];
  const careerDraftKey = (index: number) => presetKey(index, career?.id);
  const questionHeading = useRef<HTMLHeadingElement>(null);
  const practiceQuestions = career
    ? careerWarmup[career.id].map((item) => item.question)
    : roleRequirement || focusText
      ? requirementQuestions
      : questions;
  const question =
    sample?.question ??
    (lesson ? lessonPractice[lesson] : (courseText?.practicePrompt ?? practiceQuestions[selected]));
  const questionText = personal?.text ?? (sample || lesson || !courseText ? t(question) : question);
  const contextualQuestion =
    roleRequirement && !sample && !lesson
      ? `${questionText}\n\n${t("Requirement from the job posting")}\n${roleRequirement.text}`
      : focusText
        ? `${questionText}\n\n${t("Your practice requirement")}\n${focusText}`
        : null;
  const waitingForCourse = publicCourse.status === "loading";
  const sharedDraftKey = focusedCourse
    ? exerciseDraftKey({ course: focusedCourse, lesson, workSample })
    : workSample && course
      ? `work-sample:${course.id}:${course.versionId}:${roleContext?.job.versionId ?? "standalone"}:${roleContext?.focus ?? ""}`
      : tracked.id
        ? `tracked:${tracked.id}:${selected}`
        : career
          ? careerDraftKey(selected)
          : String(selected);
  const roleScope =
    separateDrafts && roleContext && roleContext.focus !== null && !sample
      ? {
          jobId: roleContext.job.id,
          versionId: roleContext.job.versionId,
          requirement: roleContext.focus,
          question: questionText,
          courseTitle: course?.title,
        }
      : undefined;
  const scopedDraftKey = roleScope
    ? `requirement:${roleScope.jobId}:${roleScope.versionId}:${roleScope.requirement}:${course?.versionId ?? ""}:${lesson ?? sharedDraftKey}`
    : undefined;
  const draftKey = personal?.key ?? scopedDraftKey ?? sharedDraftKey;
  const roleRequirementVoiceId =
    roleContext?.focus != null && !sample && !lesson
      ? `role:${roleContext.job.versionId}:${roleContext.focus}:${selected}`
      : undefined;
  const voiceQuestionId =
    scopedDraftKey ??
    (!sample && lesson && roleContext?.course
      ? `lesson:${roleContext.course.id}:${roleContext.course.versionId}:${lesson}`
      : (roleRequirementVoiceId ?? draftKey));
  const draft = drafts[draftKey] ?? empty(),
    hasText = fields.some(({ key }) => draft[key].trim());
  const roleDrafts = roleContext
    ? Object.values(drafts)
        .flatMap((entry) => {
          const scope = entry.scope;
          if (
            !scope ||
            scope.jobId !== roleContext.job.id ||
            scope.versionId !== roleContext.job.versionId ||
            !fields.some(({ key }) => entry[key].trim())
          )
            return [];
          return [{ scope, draft: entry }];
        })
        .sort((a, b) => a.scope.requirement - b.scope.requirement)
    : [];
  const simulatedEvidence = simulation?.evidence;
  const mergedEvidence = simulatedEvidence
    ? [draft.evidence, simulatedEvidence].filter(Boolean).join("\n\n")
    : null;
  const simulatedEvidenceAdded = Boolean(
    simulatedEvidence && draft.evidence.includes(simulatedEvidence),
  );
  const simulatedEvidenceFits = mergedEvidence !== null && mergedEvidence.length <= fieldLimit;
  function change(value: Partial<Draft>) {
    setTransferError("");
    const previous = draftSource.current;
    const next = {
      ...previous,
      [draftKey]: { ...(previous[draftKey] ?? empty()), ...value, scope: roleScope },
    };
    draftSource.current = next;
    setDrafts(next);
    setConfirmReset(null);
  }
  function selectFamily(path?: CareerPathId) {
    setOwnKey(null);
    const url = new URL(window.location.href);
    url.search = path ? new URLSearchParams({ path }).toString() : "";
    window.history.replaceState(null, "", url);
    setConfirmReset(null);
    setTransferError("");
  }

  function personalKey(text: string) {
    return ownQuestions.find((item) => item.text === text)?.key ?? `personal:${ownSequence.current}`;
  }

  function practicePersonal(text: string) {
    const key = personalKey(text);
    if (!draftSource.current[key]) {
      ownSequence.current++;
      draftSource.current = { ...draftSource.current, [key]: { ...empty(), personal: text } };
      setDrafts(draftSource.current);
    }
    selectFamily();
    setOwnKey(key);
    focusPrompt();
  }

  function removePersonal() {
    if (!personal || !window.confirm(t("Remove this personal question, its answers and its recordings from this tab?"))) return;
    if (!voiceControl.current?.forgetQuestion(personal.key)) {
      window.alert(t("Finish or cancel recording before removing a question."));
      return;
    }
    const next = { ...draftSource.current };
    delete next[personal.key];
    draftSource.current = next;
    setDrafts(next);
    setCopiedDraft(null);
    setConfirmReset(null);
    setTransferError("");
    setOwnKey(null);
    focusPrompt();
  }

  function revisionKey(target: RevisionTarget) {
    if (target.personal !== undefined) return personalKey(target.personal);
    return target.exercise
      ? exerciseDraftKey(target.exercise)
      : presetKey(target.index, target.path);
  }
  function canRestore(target: RevisionTarget) {
    const current = drafts[revisionKey(target)];
    return (
      !current ||
      (!current.checked.length &&
        !current.resumeLine &&
        !current.audience &&
        fields.every(({ key }) => !current[key].length))
    );
  }

  function revise(target: RevisionTarget, restore: boolean) {
    const { file } = target;
    const key = revisionKey(target);
    const old = draftSource.current;
    const updated: Draft = {
      ...(old[key] ?? empty()),
      ...(restore ? practiceFileWarmup(file).fields : {}),
      previous: file,
      personal: target.personal,
    };
    draftSource.current = { ...old, [key]: updated };
    setDrafts(draftSource.current);
    if (target.personal !== undefined) {
      if (!old[key]) ownSequence.current++;
      selectFamily();
      setOwnKey(key);
    } else if (target.exercise) {
      if (standalone) {
        setRecentExercises({ ...recentExercises, [key]: target.exercise });
        showExercise(target.exercise);
        return;
      }
    } else {
      const { path, index } = target;
      setQuestionIndices({ ...questionIndices, [path ?? "general"]: index });
      selectFamily(path);
    }
    focusPrompt();
  }

  function showExercise(exercise?: RevisionExercise) {
    setReopened(exercise ? { search: params.toString(), exercise } : null);
    setConfirmReset(null);
    setTransferError("");
    focusPrompt();
  }
  function focusPrompt() {
    window.requestAnimationFrame(() => {
      questionHeading.current?.focus({ preventScroll: true });
      questionHeading.current?.scrollIntoView({ block: "center" });
    });
  }

  function reusableDraftText() {
    const { checked, context, action, evidence, next } = draft;
    const content = {
      format: "rolefoundry-interview-warmup" as const,
      locale,
      question: contextualQuestion ?? questionText,
      role: roleContext ? { title: roleContext.job.title, company: roleContext.job.company } : null,
      fields: { context, action, evidence, next },
      checked,
    };
    if (personal)
      return serializeWarmupDraft({ ...content, version: 3, role: null, kind: "personal" });
    return serializeWarmupDraft(
      course
        ? {
            ...content,
            version: 2,
            course: { title: course.title, lesson: lesson && courseLessons[lesson].title },
          }
        : { ...content, version: 1 },
    );
  }

  async function copyReusable() {
    setTransferError("");
    setCopiedDraft(null);
    try {
      await navigator.clipboard.writeText(reusableDraftText());
      setCopiedDraft(draft);
    } catch {
      setTransferError(msg("The draft could not be copied. You can download the JSON file."));
    }
  }

  function downloadReusable() {
    try {
      const text = reusableDraftText();
      const url = URL.createObjectURL(new Blob([text], { type: "application/json;charset=utf-8" })),
        link = document.createElement("a");
      link.href = url;
      link.download = "rolefoundry-warmup.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setTransferError("");
    } catch {
      setTransferError(
        msg(
          "This warm-up draft could not be exported. Keep the text download or review your entries.",
        ),
      );
    }
  }
  function downloadRoleNotes() {
    if (!roleContext || !roleDrafts.length) return;
    const { job } = roleContext;
    const text = [
      t("Role preparation notes"),
      `${job.title} · ${job.company}`,
      t("RoleFoundry version: {version}", { version: job.version }),
      "",
      ...roleDrafts.flatMap(({ scope, draft }) => {
        const requirement = job.requirements[scope.requirement];
        return [
          `${t(requirement.priority === "mandatory" ? msg("Mandatory") : msg("Preferred"))} · ${requirement.text}`,
          scope.question,
          ...(scope.courseTitle ? [scope.courseTitle] : []),
          "",
          ...fields.flatMap(({ key, label }) =>
            draft[key].trim() ? [t(label), draft[key].trim(), ""] : [],
          ),
        ];
      }),
    ].join("\n");
    downloadFile("rolefoundry-role-preparation.txt", text, "text/plain;charset=utf-8");
  }

  function download() {
    const resources =
      roleRequirement && process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true"
        ? warmupResources(roleRequirement, locale)
        : [];
    const exercise = course && localizedCourseText(course, locale);
    const text = [
      t("Interview warm-up"),
      t("Self-review only. This is not an AI assessment, employer feedback or proof of skill."),
      "",
      ...(roleContext
        ? [
            t("Role practice context"),
            `${roleContext.job.title} · ${roleContext.job.company}`,
            t("RoleFoundry version: {version}", { version: roleContext.job.version }),
            ...roleContext.job.sources
              .filter((source) => !source.isDemo)
              .map((source) => source.url),
            `${t("Education")}: ${roleContext.job.conditions.education ?? t("Not specified")}`,
            `${t("Work authorization")}: ${roleContext.job.conditions.workAuthorization ?? t("Not specified")}`,
            `${t("Minimum experience (years)")}: ${roleContext.job.conditions.experienceYears ?? t("Not specified")}`,
            t("Focus on one published requirement"),
            roleContext.focus === null
              ? t("No requirement selected")
              : `${roleContext.job.requirements[roleContext.focus].priority === "mandatory" ? t("Mandatory") : t("Preferred")}: ${roleContext.job.requirements[roleContext.focus].text}`,
            t(
              "Published requirements are practice context, not an eligibility assessment. These prompts are independently authored, not employer questions.",
            ),
            "",
          ]
        : []),
      ...(career ? [t(career.title)] : []),
      ...(!focusedCourse && !lesson && !sample ? [questionText, ""] : []),
      ...(focusText ? [t("Your practice requirement"), focusText, ""] : []),
      ...(course && exercise
        ? [
            sample ? t(sample.title) : t("Reviewed course exercise"),
            course.title,
            course.url,
            ...(lesson ? [courseLessons[lesson].title] : []),
            ...(sample?.module ? [t(sample.module)] : []),
            ...(sample?.source ? [t(sample.source.label), sample.source.url] : []),
            t("Practice prompt"),
            sample ? t(sample.prompt) : lesson ? questionText : exercise.practicePrompt,
            t("Completion criteria"),
            sample
              ? t(sample.criteria)
              : lesson
                ? t(lessonPracticeCriteria)
                : exercise.completionCriteria,
            ...(sample ? [t("Interview rehearsal question"), questionText] : []),
            "",
          ]
        : []),
      ...fields.flatMap(({ key, label }) => [t(label), draft[key].trim() || t("Not recorded"), ""]),
      t("Your self-review"),
      ...checks.map((check, i) => `${draft.checked.includes(i) ? "[x]" : "[ ]"} ${t(check)}`),
      ...(resources.length
        ? [
            "",
            t("Learn for this requirement"),
            t(
              "These topics come from the published requirement, not an assessment of your ability. Explore reviewed resources in a new tab while keeping this answer open.",
            ),
            ...resources.flatMap((resource) => [
              resource.label,
              new URL(
                `${process.env.NEXT_PUBLIC_BASE_PATH || ""}${resource.path}`,
                window.location.origin,
              ).href,
            ]),
            t(
              "After learning, build one small example. Record what you did, an observable result and a limitation, then use that evidence to improve this answer.",
            ),
          ]
        : []),
    ].join("\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "interview-warmup.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const evidenceAnswer = {
    evidence: draft.evidence,
    limit: fieldLimit,
    onAppend: (evidence: string) => change({ evidence, imported: draft.imported ?? "practice" }),
  };
  return (
    <div className="interview-warmup">
      <WarmupIntro />
      <WarmupRoleContext
        value={roleContext}
        onChange={setRoleContext}
        structuredOutputAnswer={evidenceAnswer}
      />
      <WarmupTrackedRole
        state={tracked}
        requirement={privateRequirement}
        onRequirementChange={(text) => {
          if (tracked.id && trackedOwner)
            setTrackedRequirement({ applicationId: tracked.id, ownerId: trackedOwner, text });
        }}
      />
      {waitingForCourse && <p role="status">{t("Checking DeepLearning.AI courses…")}</p>}
      {publicCourse.status === "unavailable" && (
        <p className="notice" role="status">
          {t(
            "This course exercise is unavailable. You can still use the practice questions below.",
          )}
        </p>
      )}
      {publicCourse.status === "ready" && (
        <WarmupCourseExercise
          key={draftKey}
          course={publicCourse.course}
          lesson={publicCourse.lesson}
          workSample={publicCourse.workSample}
          jobLocation={publicCourse.jobLocation}
          structuredOutputAnswer={evidenceAnswer}
          standalone
        />
      )}
      <section className="panel" hidden={waitingForCourse}>
        {focusedCourse || lesson || sample ? (
          <>
            <h2 ref={questionHeading} tabIndex={-1}>
              {sample ? t("Rehearse your work sample") : t("Record your course exercise")}
            </h2>
            {localExercise && (
              <button className="button secondary" type="button" onClick={() => showExercise()}>
                {t("Back to my other questions")}
              </button>
            )}
            {publicCourse.status === "ready" && (
              <WarmupRevision
                key={draftKey}
                activeExercise={publicCourse}
                general={questions}
                canRestore={canRestore}
                onApply={revise}
              />
            )}
          </>
        ) : (
          <>
            {standalone && (
              <div className="warmup-career">
                <PersonalQuestion value={ownInput} onChange={setOwnInput} onPractice={practicePersonal} />
                <WarmupRevision general={questions} canRestore={canRestore} onApply={revise} />
                {Object.entries(recentExercises).map(([key, exercise]) => {
                  const unit = exercise.workSample
                    ? t(workSampleCopy[exercise.workSample].title)
                    : exercise.lesson
                      ? courseLessons[exercise.lesson].title
                      : t("Reviewed course exercise");
                  return (
                    <button
                      className="button secondary"
                      type="button"
                      key={key}
                      onClick={() => showExercise(exercise)}
                    >
                      {t("Return to {course} · {unit}", { course: exercise.course.title, unit })}
                    </button>
                  );
                })}
                <label htmlFor="warmup-career">{t("Practice by career path")}</label>
                <select
                  id="warmup-career"
                  autoComplete="off"
                  value={career?.id ?? ""}
                  onChange={(event) => {
                    if (career && linkedPrompt !== null) {
                      setQuestionIndices({ ...questionIndices, [family]: selected });
                    }
                    selectFamily(careerPaths.find(({ id }) => id === event.target.value)?.id);
                  }}
                >
                  <option value="">{t("General interview questions")}</option>
                  {careerPaths.map((path) => (
                    <option key={path.id} value={path.id}>
                      {t(path.title)}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <label htmlFor="warmup-question">{t("Choose a practice question")}</label>
            <select
              id="warmup-question"
              autoComplete="off"
              value={personal?.key ?? selected}
              onChange={(e) => {
                const key = e.currentTarget.value;
                if (ownQuestions.some((item) => item.key === key)) setOwnKey(key);
                else {
                  setOwnKey(null);
                  chooseQuestion(Number(key));
                }
                setTransferError("");
                setConfirmReset(null);
              }}
            >
              {practiceQuestions.map((question, i) => (
                <option key={question} value={i}>
                  {t(question)}
                </option>
              ))}
              {standalone && !career && ownQuestions.length > 0 && (
                <optgroup label={t("My questions")}>
                  {ownQuestions.map(({ key, text }) => (
                    <option key={key} value={key}>{t("My question · {question}", { question: text })}</option>
                  ))}
                </optgroup>
              )}
            </select>
            <p className="muted">
              {personal
                ? t("Find your questions under General interview questions. Switching questions keeps each draft in this tab.")
                : t("These are original practice prompts, not questions supplied by an employer. Switching questions keeps each draft until you leave this page.")}
            </p>
            <h2 ref={questionHeading} tabIndex={standalone ? -1 : undefined}>
              {questionText}
            </h2>
            {personal && (
              <button className="button secondary" type="button" onClick={removePersonal}>
                {t("Remove this question")}
              </button>
            )}
            {personal && process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" && (
              <PersonalQuestionStudy key={personal.key} question={personal.text} />
            )}
            {guide && (
              <details className="warmup-guide" key={guide.question}>
                <summary>{t("What evidence would make this answer stronger?")}</summary>
                <p>{t(guide.hint)}</p>
                {process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" && (
                  <div>
                    <a
                      className="text-link"
                      target="_blank"
                      rel="noopener noreferrer"
                      href={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/courses/?${new URLSearchParams({ q: guide.course })}`}
                    >
                      {t("Related DeepLearning.AI course")} · <span lang="en">{guide.course}</span>
                      <span className="sr-only"> · {t("Opens in a new tab")}</span>
                    </a>
                    {guide.exercise && (
                      <a
                        className="text-link"
                        target="_blank"
                        rel="noopener noreferrer"
                        href={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}${guide.exercise}`}
                      >
                        {t("Try a related hands-on exercise")}
                        <span className="sr-only"> · {t("Opens in a new tab")}</span>
                      </a>
                    )}
                  </div>
                )}
              </details>
            )}
          </>
        )}
        {roleContext && !sample && (
          <div className="warmup-draft-scope">
            <label className="warmup-check">
              <input
                type="checkbox"
                aria-describedby="warmup-draft-scope-help"
                checked={separateDrafts}
                onChange={(event) => {
                  setSeparateDrafts(event.target.checked);
                  setConfirmReset(null);
                }}
              />
              {t("Separate drafts by role requirement")}
            </label>
            <p className="muted" id="warmup-draft-scope-help">
              {t("Each requirement gets its own draft. Turn this off to return to the shared draft.")}
            </p>
          </div>
        )}
        {simulation && (
          <details className="notice">
            <summary>{t(simulation.preview)}</summary>
            <p className="interview-transcript">{simulation.evidence}</p>
            <button
              className="button secondary"
              type="button"
              disabled={simulatedEvidenceAdded || !simulatedEvidenceFits}
              onClick={() => {
                if (simulatedEvidenceFits)
                  change({ evidence: mergedEvidence, imported: "simulation" });
              }}
            >
              {t("Add simulated results to this answer")}
            </button>
            {simulatedEvidenceAdded && (
              <p role="status">{t("Simulated results added to your evidence.")}</p>
            )}
            {!simulatedEvidenceAdded && !simulatedEvidenceFits && (
              <p>{t("Shorten your evidence before appending the simulated results.")}</p>
            )}
          </details>
        )}
        {regression && (
          <details className="notice">
            <summary>{t("Rehearse with a local result file")}</summary>
            <p>{t(llmRegressionPrompt)}</p>
            <LlmRegressionLocalResults answer={evidenceAnswer} />
          </details>
        )}
        {(standalone || focusedCourse) && draft.previous && (
          <EarlierAnswer
            key={draftKey}
            file={draft.previous}
            current={draft}
            onRemove={() => {
              change({ previous: undefined });
              questionHeading.current?.focus();
            }}
          />
        )}
        <VoiceRehearsal
          ref={voiceControl}
          questionId={voiceQuestionId}
          followUp={course ? courseFollowUp(course) : undefined}
          prompt={
            waitingForCourse || personal
              ? null
              : {
                  text: questionText,
                  lang:
                    courseText && !sample && !lesson
                      ? courseText.lang === "zh-Hant"
                        ? "zh-TW"
                        : courseText.lang
                      : locale,
                  english:
                    focusedCourse && !sample && !lesson ? focusedCourse.practice.prompt : question,
                }
          }
          question={personal?.text ?? (roleRequirement ? (contextualQuestion ?? question) : question)}
          onDirtyChange={(dirty) => {
            voiceDirty.current = dirty;
          }}
        />
        <div className="warmup-fields">
          {fields.map(({ key, label, hint }) => (
            <div key={key}>
              <label htmlFor={`warmup-${key}`}>{t(label)}</label>
              <p id={`warmup-${key}-hint`} className="muted">
                {t(focusedCourse || lesson || sample ? courseHints[key] : hint)}
              </p>
              <textarea
                id={`warmup-${key}`}
                autoComplete="off"
                aria-describedby={`warmup-${key}-hint`}
                rows={4}
                maxLength={fieldLimit}
                value={draft[key]}
                onChange={(e) => change({ [key]: e.target.value })}
              />
            </div>
          ))}
        </div>
      </section>
      <section className="panel" hidden={waitingForCourse}>
        <h2>{t("Your self-review")}</h2>
        <p className="muted">
          {t(
            "Self-review only. This is not an AI assessment, employer feedback or proof of skill.",
          )}
        </p>
        <fieldset>
          <legend>{t("Check each point yourself")}</legend>
          {checks.map((check, i) => (
            <label className="warmup-check" key={check}>
              <input
                type="checkbox"
                autoComplete="off"
                checked={draft.checked.includes(i)}
                onChange={(e) =>
                  change({
                    checked: e.target.checked
                      ? [...draft.checked, i]
                      : draft.checked.filter((n) => n !== i),
                  })
                }
              />
              {t(check)}
            </label>
          ))}
        </fieldset>
        {roleContext?.focus != null && !tracked.id && !params.has("fromApplication") && (
          <PracticeChecklist
            key={roleContext.job.versionId + ":" + roleContext.focus}
            job={roleContext.job}
            index={roleContext.focus}
            ready={Boolean(draft.action.trim() && draft.evidence.trim())}
          />
        )}
        {career && (
          <CareerReview
            key={family}
            path={career}
            answers={careerWarmup[career.id].map((_, i) => drafts[careerDraftKey(i)])}
            onSelect={(index, field) => {
              chooseQuestion(index);
              setConfirmReset(null);
              window.requestAnimationFrame(() => {
                const target = field ? document.getElementById(`warmup-${field}`) : questionHeading.current;
                target?.focus({ preventScroll: true });
                target?.scrollIntoView({ block: "center" });
              });
            }}
          />
        )}
        {((draft.action.trim() && draft.evidence.trim()) || draft.audience) && (
          <AudiencePractice
            key={`audience:${draftKey}`}
            source={[draft.action, draft.evidence].filter(Boolean).join("\n\n")}
            simulated={Boolean(career || sample || course || lesson || draft.imported || simulation)}
            notes={draft.audience}
            onChange={(audience) => change({ audience })}
          />
        )}
        <WarmupResumeLine
          key={`resume-line:${draftKey}`}
          action={draft.action}
          evidence={draft.evidence}
          line={draft.resumeLine}
          practice={Boolean(career || sample || course || lesson || draft.imported || simulation)}
          simulation={!!career || draft.imported === "simulation"}
          onChange={(resumeLine) => change({ resumeLine })}
        />
        {sample && (
          <WorkSampleTalkingPoints
            key={draftKey}
            ready={Boolean(draft.action.trim() && draft.evidence.trim())}
            notes={fields.flatMap(({ key, label }) =>
              draft[key].trim() ? [{ label: t(label), value: draft[key].trim() }] : [],
            )}
          />
        )}
        {switching ? (
          <p className="muted">
            {t("Keep writing while the language changes. Downloads and copying will be available shortly.")}
          </p>
        ) : languageFailed ? (
          <p className="muted">{t("The language could not be changed. Downloads will use the current language.")}</p>
        ) : null}
        <div className="button-row">
          <button className="button primary" disabled={!hasText || !!switching} onClick={download}>
            {t("Download this practice")}
          </button>
          {roleDrafts.length > 1 && (
            <button className="button secondary" type="button" disabled={!!switching} onClick={downloadRoleNotes}>
              {t("Download role preparation notes")}
            </button>
          )}
          <button
            type="button"
            className="button secondary"
            disabled={!hasText || !!switching}
            onClick={downloadReusable}
          >
            {t("Download reusable draft (JSON)")}
          </button>
          <button
            type="button"
            className="button secondary"
            disabled={!hasText || !!switching}
            onClick={() => void copyReusable()}
          >
            {t("Copy reusable draft (JSON)")}
          </button>
          <Link
            className="button secondary"
            href="/review/"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("Open reader feedback tool ↗")}
          </Link>
          {process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && (
            <Link
              className="button secondary"
              href="/feedback/"
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("Open private practice notes ↗")}
            </Link>
          )}
          {process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && course && (
            <Link
              className="button secondary"
              href={workSamplePortfolioHref}
              target="_blank"
              rel="noopener noreferrer"
              prefetch={false}
            >
              {t("Prepare portfolio draft")}
              <span className="sr-only"> · {t("Opens in a new tab")}</span>
            </Link>
          )}
          <button
            className="button secondary"
            disabled={!hasText && !draft.checked.length && !draft.resumeLine && !draft.audience}
            onClick={() => setConfirmReset(draftKey)}
          >
            {t("Clear this answer")}
          </button>
          {returnToPractice && (publicCourse.status !== "general" || simulation) && (
            <Link className="button secondary" href={returnToPractice} prefetch={false}>
              {t("Back to interview practice task")}
            </Link>
          )}
          {returnToProject && publicCourse.status === "ready" && (
            <Link className="button secondary" href={returnToProject} prefetch={false}>
              {t("Back to this portfolio project")}
            </Link>
          )}
        </div>
        <p className="muted">
          {t(
            "Keep the reusable file, then review and import it in your signed-in practice notes. Importing does not save or request an AI report.",
          )}
        </p>
        <p className="muted">
          {t(
            "For a second opinion, download the reusable JSON and share it with someone you trust. They can use the reader feedback tool and return a review file.",
          )}
        </p>
        {copiedDraft === draft && (
          <p role="status">
            {t("Draft copied. Paste it into the reader feedback tool or private practice notes.")}
          </p>
        )}
        {transferError && (
          <p role="alert" className="notice">
            {t(transferError)}
          </p>
        )}
        {focusedCourse && (
          <WarmupShortlistRehearsal
            course={focusedCourse}
            evidenceReady={Boolean(draft.action.trim() && draft.evidence.trim())}
          />
        )}
        {confirmReset === draftKey && (
          <div role="group" aria-label={t("Confirm clearing this answer")}>
            <p>
              {t("Clear the answer and self-review for this question? Other questions are kept.")}
            </p>
            <div className="button-row">
              <button className="button secondary" onClick={() => change(empty())}>
                {t("Confirm clear")}
              </button>
              <button className="button secondary" onClick={() => setConfirmReset(null)}>
                {t("Keep this answer")}
              </button>
            </div>
          </div>
        )}
      </section>
      <section className="panel">
        <h2>{t("Continue your preparation")}</h2>
        <div className="button-row">
          <Link className="button secondary" prefetch={false} href="/prepare/">
            {t("Build my preparation plan")}
          </Link>
          <Link className="button secondary" prefetch={false} href="/follow-up/">
            {t("Write a follow-up email")}
          </Link>
          <Link
            className="button secondary"
            prefetch={false}
            href={mockInterviewHref ?? "/interviews/"}
            target={mockInterviewHref ? "_blank" : undefined}
            rel={mockInterviewHref ? "noopener noreferrer" : undefined}
          >
            {requirementInterviewHref
              ? t("Mock interview for this requirement")
              : mockInterviewHref
                ? t("Mock interview for this career path · sign in required")
                : t("AI mock interview · sign in required")}
            {mockInterviewHref && <span className="sr-only"> · {t("Opens in a new tab")}</span>}
          </Link>
          <Link className="button secondary" prefetch={false} href="/feedback/">
            {t("Record real interview feedback · sign in required")}
          </Link>
        </div>
      </section>
    </div>
  );
}
