"use client";
import { GuardedLink as Link, useNavigationCheck } from "../ui/navigation-guard";
import { PageHeading } from "../ui/page-heading";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import type {
  CareerProfile,
  CapabilityEvidence,
  EvidencePage,
  PublicEvidenceInput,
} from "@/modules/profile/model";
import type { SkillClient } from "@/modules/skills/ports";
import type { SkillDictionary } from "@/modules/skills/model";
import type { ProfileClient } from "@/modules/profile/ports";
import { ApplicationError } from "@/modules/platform/errors";
import { msg, useI18n } from "@/lib/i18n";
import { PreferencesForm } from "./preferences-form";
import { EvidenceForm } from "./evidence-form";
import {
  interviewPracticeHref,
  interviewReflectionHref,
  practiceSourceFromSearch,
  type PracticePortfolio,
  type PracticePortfolioEntry,
  type PracticeSource,
} from "@/modules/interview/practice-portfolio";
import {
  learningPracticeSourceFromSearch,
  type LearningPracticePortfolio,
  type LearningPracticeSource,
} from "@/modules/learning/practice-portfolio";
import { EvidenceCard } from "./evidence-card";
import { DemoImport } from "./demo-import";
import {
  workshopPortfolioRoutes,
  workSamplePortfolioKind,
  workSamplePortfolioSignInHref,
} from "@/modules/outcomes/work-sample-portfolio";

import { takeWorkshopPortfolioDraft } from "@/lib/workshop-portfolio-transfer";
import type { PortableWarmup } from "@/modules/outcomes/portable-warmup";

type DraftKind = "preferences" | "evidence";
type EvidenceEditor =
  | CapabilityEvidence
  | { portfolio: PracticePortfolio | LearningPracticePortfolio }
  | { warmupPreview: PortableWarmup }
  | "new"
  | "new-portfolio"
  | null;
function editorKey(editor: EvidenceEditor) {
  if (!editor || typeof editor === "string") return editor;
  if ("warmupPreview" in editor) return "new-portfolio";
  if (!("portfolio" in editor)) return editor.versionId;
  const { portfolio } = editor;
  return "planId" in portfolio
    ? `${portfolio.planId}:${portfolio.referenceId}`
    : `${portfolio.sessionId}:${portfolio.taskIndex}`;
}
/** Screen orchestration depends only on an injected client port. Child forms own draft state. */
export function ProfileScreen({
  client,
  dictionary,
  practicePortfolio,
  learningPortfolio,
}: {
  client: ProfileClient;
  dictionary: SkillClient;
  practicePortfolio?: (source: PracticeSource) => Promise<PracticePortfolio>;
  learningPortfolio?: (source: LearningPracticeSource) => Promise<LearningPracticePortfolio>;
}) {
  const { t } = useI18n();
  const [skills, setSkills] = useState<SkillDictionary | null>(null);
  const [profile, setProfile] = useState<CareerProfile | null>(null);
  const [page, setPage] = useState<EvidencePage | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  // Error and notice hold English keys (or server messages) and are translated on render.
  const [error, setError] = useState("");
  const [unauthorized, setUnauthorized] = useState(false);
  const [signInHref, setSignInHref] = useState("/account/");
  const [notice, setNotice] = useState("");
  const [preferencesReset, setPreferencesReset] = useState(0);
  const [editor, setEditor] = useState<EvidenceEditor>(null);
  const [interviewReturn, setInterviewReturn] = useState<PracticePortfolioEntry | null>(null);
  const practiceAttempted = useRef(false);
  const live = useRef(true),
    generation = useRef(0),
    mutationEpoch = useRef(0),
    owner = useRef<string | null>(null);
  const drafts = useRef(new Map<DraftKind, { ownerId: string; source: string }>());
  const snapshot = useRef<{ ownerId: string; revision: number } | null>(null);
  const editorSource = editorKey(editor);
  const existingEvidence =
    editor && typeof editor === "object" && "versionId" in editor ? editor : undefined;
  const warmupPreview =
    editor && typeof editor === "object" && "warmupPreview" in editor
      ? editor.warmupPreview
      : undefined;
  const practiceDraft =
    editor && typeof editor === "object" && "portfolio" in editor ? editor.portfolio : null;
  const learningDraft = practiceDraft && "planId" in practiceDraft ? practiceDraft : null;
  const interviewDraft = practiceDraft && "sessionId" in practiceDraft ? practiceDraft : null;
  const activeSources = useRef<{ preferences: string; evidence: string | null }>({
    preferences: "0",
    evidence: null,
  });
  activeSources.current = { preferences: String(preferencesReset), evidence: editorSource };
  const hasDraft = useCallback(
    (kind?: DraftKind) =>
      [...drafts.current].some(
        ([key, value]) =>
          (!kind || key === kind) &&
          value.ownerId === owner.current &&
          value.source === activeSources.current[key],
      ),
    [],
  );
  function trackDraft(
    kind: DraftKind,
    source: string,
    forOwner: string | undefined,
    dirty: boolean,
  ) {
    if (!forOwner || owner.current !== forOwner) return;
    if (!dirty) {
      if (drafts.current.get(kind)?.source === source) drafts.current.delete(kind);
      return;
    }
    if (activeSources.current[kind] === source)
      drafts.current.set(kind, { ownerId: forOwner, source });
  }
  function discard(kind?: DraftKind) {
    const form =
      kind === "preferences"
        ? t("Career preferences")
        : kind === "evidence"
          ? t("Capability evidence")
          : t("My skill profile");
    return !hasDraft(kind) || window.confirm(t("Discard unsaved changes in {form}?", { form }));
  }
  function chooseEditor(next: typeof editor) {
    const nextSource = editorKey(next);
    if (nextSource === editorSource || !discard("evidence")) return;
    drafts.current.delete("evidence");
    setEditor(next);
  }
  useNavigationCheck(
    () => !hasDraft() || window.confirm(t("You have unsaved profile changes. Leave this page?")),
  );
  useEffect(() => {
    const leave = (event: BeforeUnloadEvent) => {
      if (hasDraft()) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [hasDraft]);

  const reportError = useCallback((err: unknown) => {
    if (!live.current) return;
    const denied = err instanceof ApplicationError && [401, 403].includes(err.status);
    if (denied) {
      generation.current++;
      mutationEpoch.current++;
      owner.current = null;
      drafts.current.clear();
      snapshot.current = null;
      setProfile(null);
      setPage(null);
      setSkills(null);
      setEditor(null);
      setInterviewReturn(null);
      setNotice("");
      setBusy(false);
    }
    setError(
      err instanceof ApplicationError ? err.message : msg("Unable to load the profile. Try again."),
    );
    setUnauthorized(denied);
  }, []);
  const read = useCallback(async () => {
    const stamp = ++generation.current;
    try {
      const [nextProfile, nextPage, nextSkills] = await Promise.all([
        client.read(),
        client.list({ limit: 20 }),
        dictionary.get(),
      ]);
      if (!live.current || stamp !== generation.current) return false;
      if (!nextProfile.ownerId || nextProfile.ownerId !== nextPage.ownerId)
        throw new ApplicationError(
          "RF_UNAUTHORIZED",
          401,
          msg("Your account changed. Refresh the private tracker."),
        );
      if (owner.current !== nextProfile.ownerId) {
        drafts.current.clear();
        snapshot.current = null;
        mutationEpoch.current++;
        setBusy(false);
        setProfile(null);
        setPage(null);
        setSkills(null);
        setEditor(null);
        setInterviewReturn(null);
        setNotice("");
        owner.current = nextProfile.ownerId;
      }
      setUnauthorized(false);
      if (nextSkills.version !== nextPage.dictionaryVersion)
        throw new ApplicationError(
          "RF_CONFLICT",
          409,
          msg("The dictionary changed. Reload before continuing."),
        );
      if (nextProfile.revision !== nextPage.revision)
        throw new ApplicationError(
          "RF_CONFLICT",
          409,
          msg("Your profile changed during loading. Reload to continue."),
        );
      if (
        snapshot.current?.ownerId === nextProfile.ownerId &&
        snapshot.current.revision !== nextProfile.revision &&
        !hasDraft("preferences")
      )
        setPreferencesReset((value) => value + 1);
      snapshot.current = { ownerId: nextProfile.ownerId, revision: nextProfile.revision };
      owner.current = nextProfile.ownerId;
      setSkills(nextSkills);
      setProfile(nextProfile);
      setPage(nextPage);
      setUnauthorized(false);
      setError("");
      return true;
    } catch (err) {
      if (live.current && stamp === generation.current) reportError(err);
      return false;
    }
  }, [client, dictionary, reportError, hasDraft]);
  useEffect(() => {
    live.current = true;
    const draftKind = workSamplePortfolioKind(window.location.search);
    if (draftKind)
      setSignInHref(
        draftKind === "work-sample"
          ? workSamplePortfolioSignInHref
          : workshopPortfolioRoutes[draftKind].signIn,
      );
    void read().finally(() => {
      if (live.current) setLoading(false);
    });
    const focus = () => {
      void read();
    };
    window.addEventListener("focus", focus);
    return () => {
      live.current = false;
      generation.current++;
      window.removeEventListener("focus", focus);
    };
  }, [read]);
  const profileOwner = profile?.ownerId;
  useEffect(() => {
    if (!profileOwner || practiceAttempted.current) return;
    const search = window.location.search;
    const draftKind = workSamplePortfolioKind(search);
    if (draftKind) {
      practiceAttempted.current = true;
      const draft = draftKind === "work-sample" ? null : takeWorkshopPortfolioDraft(draftKind);
      setEditor((current) => current ?? (draft ? { warmupPreview: draft } : "new-portfolio"));
      return;
    }
    const interview = practiceSourceFromSearch(search);
    const learning = learningPracticeSourceFromSearch(search);
    if (interview && learning) return;
    const request =
      learning && learningPortfolio
        ? learningPortfolio(learning).then((draft) =>
            draft.planId === learning.planId && draft.referenceId === learning.referenceId
              ? draft
              : null,
          )
        : interview && practicePortfolio
          ? practicePortfolio(interview).then((draft) =>
              draft.sessionId === interview.sessionId && draft.taskIndex === interview.taskIndex
                ? draft
                : null,
            )
          : null;
    if (!request) return;
    practiceAttempted.current = true;
    const token = mutationEpoch.current;
    void request
      .then((draft) => {
        if (!live.current || owner.current !== profileOwner || mutationEpoch.current !== token)
          return;
        if (!draft || draft.ownerId !== profileOwner) return;
        if ("sessionId" in draft)
          setInterviewReturn({
            sessionId: draft.sessionId,
            taskIndex: draft.taskIndex,
            retakeId: interview?.retakeId,
          });
        setEditor((current) => current ?? { portfolio: draft });
      })
      .catch(() => {
        if (live.current && owner.current === profileOwner && mutationEpoch.current === token)
          setNotice(
            learning
              ? msg("The saved learning practice reference is unavailable.")
              : msg("The saved interview practice reference is unavailable."),
          );
      });
  }, [profileOwner, practicePortfolio, learningPortfolio]);
  const practiceTarget =
    learningDraft?.referenceId ??
    interviewDraft?.sessionId ??
    (editorSource === "new-portfolio" ? editorSource : null);
  useEffect(() => {
    if (!practiceTarget) return;
    const section = document.getElementById("capability-evidence");
    section?.focus({ preventScroll: true });
    section?.scrollIntoView({ block: "start" });
  }, [practiceTarget]);
  async function mutate(
    work: () => Promise<unknown>,
    message: string,
    {
      resetPreferences = false,
      closeEvidence = false,
    }: { resetPreferences?: boolean; closeEvidence?: boolean } = {},
  ) {
    const expectedOwner = profile?.ownerId;
    if (!expectedOwner || owner.current !== expectedOwner) return;
    const token = ++mutationEpoch.current;
    generation.current++;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
      if (!live.current || owner.current !== expectedOwner) return;
      if (closeEvidence) {
        drafts.current.delete("evidence");
        setEditor(null);
      }
      if ((await read()) && live.current && owner.current === expectedOwner) {
        if (resetPreferences && hasDraft("preferences")) {
          drafts.current.delete("preferences");
          setPreferencesReset((value) => value + 1);
        }
        setNotice(message);
      }
    } catch (err) {
      if (live.current && owner.current === expectedOwner) reportError(err);
    } finally {
      if (live.current && token === mutationEpoch.current) setBusy(false);
    }
  }
  async function loadMore() {
    if (!page?.nextCursor || !page.ownerId || owner.current !== page.ownerId) return;
    const current = page,
      stamp = ++generation.current,
      token = ++mutationEpoch.current;
    setBusy(true);
    try {
      const next = await client.list({ limit: 20, cursor: current.nextCursor! });
      if (!live.current || stamp !== generation.current) return;
      if (next.ownerId !== current.ownerId)
        throw new ApplicationError(
          "RF_UNAUTHORIZED",
          401,
          msg("Your account changed. Refresh the private tracker."),
        );
      if (
        next.revision !== current.revision ||
        next.dictionaryVersion !== current.dictionaryVersion
      )
        throw new ApplicationError(
          "RF_CONFLICT",
          409,
          msg("Your profile changed during loading. Reload to continue."),
        );
      setPage({ ...next, data: [...current.data, ...next.data] });
    } catch (err) {
      if (live.current && stamp === generation.current) reportError(err);
    } finally {
      if (live.current && token === mutationEpoch.current) setBusy(false);
    }
  }
  async function saveEvidence(input: PublicEvidenceInput) {
    if (!profile) return;
    await mutate(
      () =>
        existingEvidence
          ? client.edit(
              existingEvidence.id,
              {
                expectedRevision: profile.revision,
                expectedVersion: existingEvidence.version,
                evidence: input,
              },
              profile.ownerId,
            )
          : client.create({ expectedRevision: profile.revision, evidence: input }, profile.ownerId),
      msg("Evidence saved. Recommendations using an older profile revision need refreshing."),
      { closeEvidence: true },
    );
  }
  return (
    <>
      <PageHeading
        eyebrow={t("YOUR PRIVATE CAREER PROFILE")}
        title={t("Claims, context and evidence.")}
        description={t(
          "Keep your preferences and evidence together. A missing skill record means unknown, and course completion does not prove ability.",
        )}
      />
      <div className="notice inline">
        <p>
          {t(
            "Preferences and evidence are saved privately to this account. Browser demo data is imported only after your review and approval.",
          )}
          <Link className="text-link" href="/dictionary/">
            {t("View the shared skill dictionary ↗")}
          </Link>
        </p>
      </div>
      {loading && <p role="status">{t("Loading your private profile…")}</p>}
      {error && (
        <div role="alert" className="notice profile-alert">
          <p>{t(error)}</p>
          {unauthorized && (
            <Link className="button secondary" href={signInHref}>
              {t("Sign in to your account")}
            </Link>
          )}
          <button
            className="button secondary"
            disabled={busy}
            onClick={() => {
              if (!discard()) return;
              setBusy(true);
              setError("");
              void read()
                .then((success) => {
                  if (success) {
                    drafts.current.clear();
                    setEditor(null);
                    setPreferencesReset((value) => value + 1);
                  }
                })
                .catch(reportError)
                .finally(() => setBusy(false));
            }}
          >
            {t("Reload profile")}
          </button>
        </div>
      )}
      {notice && (
        <p role="status" className="notice">
          {t(notice)}
        </p>
      )}
      {!unauthorized && profile && page && skills && (
        <Fragment key={profile.ownerId}>
          <div className="profile-account-grid section-block">
            <PreferencesForm
              key={`${profile.ownerId}:${preferencesReset}`}
              profile={profile}
              busy={busy}
              onDirtyChange={(dirty) =>
                trackDraft("preferences", String(preferencesReset), profile.ownerId, dirty)
              }
              onSave={(value, expectedRevision) =>
                mutate(
                  () => client.update({ ...value, expectedRevision }, profile.ownerId),
                  msg("Preferences saved. Previous recommendations need refreshing."),
                  { resetPreferences: true },
                )
              }
            />
            <section className="panel">
              <h2>{t("How evidence is interpreted")}</h2>
              <ul className="detail-list">
                <li>{t("Self-reports are your own claims.")}</li>
                <li>
                  {t("Portfolio links are references; their contents are not fetched or reviewed.")}
                </li>
                <li>{t("Scenario responses retain their question and rubric versions.")}</li>
                <li>
                  {t(
                    "Resume claims require source confirmation before their producing service records them.",
                  )}
                </li>
                <li>
                  {t("Edits create new versions; previous versions remain visible until deletion.")}
                </li>
              </ul>
              <p className="muted">
                {profile.updatedAt
                  ? t("Current profile revision: {revision}. Updated {date}.", {
                      revision: profile.revision,
                      date: profile.updatedAt.slice(0, 10),
                    })
                  : t("Current profile revision: {revision}. Updated after your first save.", {
                      revision: profile.revision,
                    })}
              </p>
            </section>
          </div>
          <section
            className="section-block"
            id="capability-evidence"
            tabIndex={-1}
            aria-labelledby="capability-evidence-heading"
          >
            <div className="section-heading">
              <div>
                <h2 id="capability-evidence-heading">{t("Capability evidence")}</h2>
                <p className="muted">
                  {t(
                    "Evidence is private. A wrong scenario answer does not erase previous experience.",
                  )}
                </p>
              </div>
              <button
                className="button primary"
                disabled={busy}
                onClick={() => chooseEditor("new")}
              >
                {t("Add claim or reference")}
              </button>
            </div>
            {(practiceDraft || interviewReturn) && (
              <p>
                {practiceDraft && (
                  <>
                    {t(
                      "Review this private practice reference before adding it to your profile.",
                    )}{" "}
                  </>
                )}
                {learningDraft ? (
                  <Link href={`/learning/?plan=${learningDraft.planId}`}>
                    {t("Back to learning plan")}
                  </Link>
                ) : interviewReturn ? (
                  <Link
                    href={
                      interviewReturn.retakeId
                        ? interviewReflectionHref(interviewReturn.retakeId)
                        : interviewPracticeHref(
                            interviewReturn.sessionId,
                            interviewReturn.taskIndex,
                          )
                    }
                  >
                    {interviewReturn.retakeId
                      ? t("Back to retake reflection")
                      : t("Back to interview practice task")}
                  </Link>
                ) : null}
              </p>
            )}
            {interviewDraft && interviewReturn?.retakeId && (
              <p className="muted">
                {t(
                  "In the context field, describe what you tried, what changed, and which result you can show an interviewer.",
                )}
              </p>
            )}
            {editor && (
              <EvidenceForm
                key={editorSource}
                initial={existingEvidence}
                ownerId={profile.ownerId}
                startPortfolio={editorSource === "new-portfolio"}
                warmupPreview={warmupPreview}
                draft={
                  learningDraft
                    ? {
                        source: "portfolio-reference",
                        label: t("Learning practice work sample"),
                        context: learningDraft.summary,
                        observedAt: learningDraft.createdAt,
                        skills: learningDraft.skills
                          .filter((id) =>
                            skills.skills.some(
                              (skill) => skill.id === id && skill.status === "active",
                            ),
                          )
                          .slice(0, 9),
                        url: learningDraft.url,
                      }
                    : interviewDraft
                      ? {
                          source: "portfolio-reference",
                          label: t("Interview practice work sample"),
                          context: t("Practice resource: {course}", {
                            course: interviewDraft.courseTitle,
                          }),
                          observedAt: new Date().toISOString(),
                          skills: skills.skills.some(
                            (skill) =>
                              skill.id === interviewDraft.skill && skill.status === "active",
                          )
                            ? [interviewDraft.skill]
                            : [],
                          url: interviewDraft.url,
                        }
                      : undefined
                }
                skillOptions={skills.skills}
                busy={busy}
                onSave={saveEvidence}
                onDirtyChange={(dirty) =>
                  trackDraft("evidence", editorSource!, profile.ownerId, dirty)
                }
                onCancel={() => chooseEditor(null)}
              />
            )}
            {!page.data.length && (
              <div className="panel">
                <h3>{t("No evidence recorded yet")}</h3>
                <p>
                  {t(
                    "Add a self-report or portfolio reference. We do not turn course progress into verified skills.",
                  )}
                </p>
              </div>
            )}
            <div className="profile-evidence-list">
              {page.data.map((evidence) => (
                <EvidenceCard
                  key={evidence.versionId}
                  evidence={evidence}
                  busy={busy}
                  onEdit={() => chooseEditor(evidence)}
                  onDelete={() =>
                    mutate(
                      () =>
                        client.remove(
                          evidence.id,
                          {
                            expectedRevision: profile.revision,
                            expectedVersion: evidence.version,
                          },
                          profile.ownerId,
                        ),
                      msg(
                        "Evidence and its history deleted. Dependent recommendations need refreshing.",
                      ),
                      {
                        closeEvidence: existingEvidence?.id === evidence.id,
                      },
                    )
                  }
                  onHistory={() => client.history(evidence.id)}
                />
              ))}
            </div>
            {page.nextCursor && (
              <button className="button secondary" disabled={busy} onClick={() => void loadMore()}>
                {t("Load more evidence")}
              </button>
            )}
          </section>
          {profile.revision === 0 && (
            <DemoImport
              busy={busy}
              onImport={(input) => {
                if (!discard("preferences")) return Promise.resolve();
                return mutate(
                  () => client.importDemo(input, profile.ownerId),
                  msg(
                    "Reviewed demo preferences and skill claims imported. Other local data remains in this browser.",
                  ),
                  { resetPreferences: true },
                );
              }}
            />
          )}
        </Fragment>
      )}
    </>
  );
}
