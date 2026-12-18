"use client";
import { Suspense, useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { GuardedLink as Link, useNavigationCheck } from "../ui/navigation-guard";
import { useSearchParams } from "next/navigation";
import { PageHeading } from "../ui/page-heading";
import { msg, useI18n } from "@/lib/i18n";
import { ApplicationError } from "@/modules/platform/errors";
import type { PacketClient } from "@/modules/outcomes/ports";
import {
  packetChecks,
  packetInputSchema,
  type ApplicationPacket,
  type PacketInput,
} from "@/modules/outcomes/model";
import {
  parsePortableDraft,
  serializePortableDraft,
  portableDraftMaxBytes,
  type PortableDraft,
} from "@/modules/outcomes/portable-draft";
import type { CatalogClient } from "@/modules/jobs/ports";
import type { PublishedJob } from "@/modules/jobs/model";
import {
  preparationApplicationId,
  preparationJobId,
  preparationFromJob,
} from "@/modules/outcomes/job-draft";
import { letterPlaceholderCount, nextLetterPlaceholder } from "@/modules/outcomes/letter";
import { preparePacket } from "@/modules/outcomes/planner";
import type { SkillClient } from "@/modules/skills/ports";
import type { SkillDictionary } from "@/modules/skills/model";
import type { ResumeClient } from "@/modules/resume/ports";
import { applicationStudyId } from "@/modules/applications/record-state";
import type { ApplicationClient } from "@/modules/applications/ports";
import type { ResumeChoicePage } from "@/modules/applications/model";
import type { ResumeVersion } from "@/modules/resume/model";
import { TrackedPreparationRequest, type TrackedPreparation } from "./tracked-preparation-request";
import { PacketPicker } from "./packet-picker";
import { ApplicationMentions } from "../jobs/application-mentions";
import { RelatedJobSearch } from "./related-job-search";
import { ResumeExamples } from "./resume-examples";
import { RequirementRehearsal } from "./requirement-rehearsal";
import { LetterReview } from "./letter-review";
import { PreparationLearning, packetTopics } from "./preparation-learning";
import { PreparationScenarios } from "./preparation-scenarios";
import { PreparationRequirements } from "./preparation-requirements";
import "./preparation.css";

function showPacketSection(target: HTMLElement | null) {
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: "start" });
}

const checkLabels = {
  source: msg("Verify the original opening, location and work authorization."),
  evidence: msg("Check each resume fact and explain your own contribution."),
  letter: msg("Personalize the letter and remove every placeholder."),
  destination: msg("Confirm the application destination before sending yourself."),
};
type LinkedRole =
  { status: "loading" } | { status: "ready"; job: PublishedJob } | { status: "error" };
function PreparationRoleRequest({
  catalog,
  onChange,
}: {
  catalog: Pick<CatalogClient, "find">;
  onChange: (value: LinkedRole | null) => void;
}) {
  const search = useSearchParams().toString();
  useEffect(() => {
    if (!new URLSearchParams(search).has("job")) {
      onChange(null);
      return;
    }
    const id = preparationJobId(search);
    if (!id) {
      onChange({ status: "error" });
      return;
    }
    let cancelled = false;
    onChange({ status: "loading" });
    void catalog
      .find(id)
      .then((job) => {
        if (!cancelled) onChange({ status: "ready", job });
      })
      .catch(() => {
        if (!cancelled) onChange({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [catalog, search, onChange]);
  return null;
}
type Props = {
  catalog: Pick<CatalogClient, "find" | "list"> | null;
  packets: PacketClient;
  skills: SkillClient;
  resumes: ResumeClient;
  applications: ApplicationClient;
};
export function PreparationScreen({ catalog, packets, skills, resumes, applications }: Props) {
  const { t, locale } = useI18n();
  const [linkedRole, setLinkedRole] = useState<LinkedRole | null>(null),
    [draftRoleId, setDraftRoleId] = useState<string | null>(null),
    [trackedRole, setTrackedRole] = useState<TrackedPreparation | null>(null),
    [hiddenExternalId, setHiddenExternalId] = useState<string | null>(null),
    [roleNotice, setRoleNotice] = useState("");
  const [letterNotice, setLetterNotice] = useState("");
  const [portable, setPortable] = useState<PortableDraft | null>(null),
    [transferError, setTransferError] = useState(""),
    [transferNotice, setTransferNotice] = useState("");
  const transferEpoch = useRef(0);
  const [input, setInput] = useState<PacketInput>({
    title: "",
    company: "",
    description: "",
    resumeVersionId: null,
    locale,
  });
  const [dictionary, setDictionary] = useState<SkillDictionary | null>(null),
    [version, setVersion] = useState<ResumeVersion | null>(null);
  const [records, setRecords] = useState<ApplicationPacket[]>([]),
    [record, setRecord] = useState<ApplicationPacket | null>(null);
  const [choices, setChoices] = useState<ResumeChoicePage>({ data: [], nextCursor: null });
  const titleRef = useRef<HTMLInputElement>(null);
  const companyRef = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLHeadingElement>(null);
  const [issue, setIssue] = useState<{ id: number; field: string; message: string }>();
  const letterRef = useRef<HTMLTextAreaElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const rehearse = useRef<((start: number) => void) | null>(null);
  const [requiredOnly, setRequiredOnly] = useState(false);
  const examplesDirty = useRef(false);
  const [{ plan, previewId }, setPlan] = useReducer(
    (current, plan: ReturnType<typeof preparePacket> | null) => ({ plan, previewId: current.previewId + 1 }),
    { plan: null as ReturnType<typeof preparePacket> | null, previewId: 0 },
  );
  const invalid = issue?.id === previewId ? issue : null;
  const topics = useMemo(() => (plan && catalog ? packetTopics(plan) : null), [plan, catalog]);
  useEffect(() => {
    showPacketSection(results.current);
  }, [previewId]);
  function fieldAlert(field: string) {
    return invalid?.field === field ? (
      <p id="packet-input-error" className="notice warning" role="alert">
        {t(invalid.message)}
      </p>
    ) : null;
  }
  function fieldValidity(field: string) {
    return invalid?.field === field
      ? { "aria-invalid": true, "aria-describedby": "packet-input-error" }
      : {};
  }
  const [letter, setLetter] = useState("");
  const [checked, setChecked] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [ready, setReady] = useState(false),
    [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false),
    [guest, setGuest] = useState(false);
  const savedInput = useRef<PacketInput | null>(null);
  const previewBaseline = useRef<{ letter: string; checked: readonly string[] }>({
    letter: "",
    checked: [],
  });
  const editedPreview = () =>
    letter !== previewBaseline.current.letter ||
    checked.length !== previewBaseline.current.checked.length ||
    checked.some((id) => !previewBaseline.current.checked.includes(id));
  const hasUnsaved = () => {
    const saved = savedInput.current;
    const targetChanged = saved
      ? input.title !== saved.title ||
        input.company !== saved.company ||
        input.description !== saved.description ||
        input.resumeVersionId !== saved.resumeVersionId
      : !!(input.title || input.company || input.description || input.resumeVersionId);
    return targetChanged || editedPreview() || examplesDirty.current;
  };
  const confirmLeave = () =>
    !hasUnsaved() ||
    window.confirm(t("You have unsaved application preparation. Leave this draft?"));
  const confirmPreview = () =>
    examplesDirty.current
      ? window.confirm(t("Discard the local examples and any unsaved preview edits?"))
      : !editedPreview() || window.confirm(t("Discard the unsaved letter and checklist changes for this preview?"));
  useNavigationCheck(confirmLeave);
  const hasUnsavedNow = useRef(hasUnsaved);
  hasUnsavedNow.current = hasUnsaved;
  useEffect(() => {
    const leave = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedNow.current()) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, []);
  const owner = useRef<string | null>(null),
    hadOwner = useRef(false),
    autoOpened = useRef(false),
    selected = useRef<string | null>(null),
    live = useRef(true),
    generation = useRef(0),
    locked = useRef(false),
    keys = useRef(new Map<string, string>());
  const clear = useCallback(() => {
    savedInput.current = null;
    previewBaseline.current = { letter: "", checked: [] };
    transferEpoch.current++;
    setDraftRoleId(null);
    setTrackedRole(null);
    setHiddenExternalId(null);
    setRoleNotice("");
    setPortable(null);
    setTransferError("");
    setTransferNotice("");
    selected.current = null;
    setRecords([]);
    setRecord(null);
    setVersion(null);
    setPlan(null);
    setLetter("");
    setChecked([]);
    setChoices({ data: [], nextCursor: null });
    setReady(false);
    setInput({ title: "", company: "", description: "", resumeVersionId: null, locale: "en" });
    keys.current.clear();
  }, []);
  const fail = useCallback(
    (e: unknown) => {
      if (!live.current) return;
      if (e instanceof ApplicationError && [401, 403].includes(e.status)) {
        const initialGuest = e.status === 401 && owner.current === null && !hadOwner.current;
        setGuest(initialGuest);
        if (owner.current) clear();
        else {
          setRecords([]);
          setRecord(null);
          setChoices({ data: [], nextCursor: null });
          setReady(false);
        }
        owner.current = null;
        if (initialGuest) {
          setError("");
          return;
        }
      }
      setError(
        e instanceof ApplicationError
          ? e.message
          : msg("Preparation is unavailable. Your draft has not been submitted."),
      );
    },
    [clear],
  );
  const load = useCallback(async () => {
    if (locked.current) return;
    const stamp = ++generation.current;
    try {
      const page = await packets.list();
      if (!live.current || stamp !== generation.current) return;
      if (owner.current && owner.current !== page.ownerId) clear();
      if (selected.current && !page.data.some((item) => item.id === selected.current)) clear();
      owner.current = page.ownerId;
      hadOwner.current = true;
      setGuest(false);
      setRecords(page.data);
      setReady(true);
      setError("");
      const refs = await applications.resumeChoices();
      if (live.current && stamp === generation.current) setChoices(refs);
    } catch (e) {
      if (stamp === generation.current) fail(e);
    }
  }, [packets, applications, clear, fail]);
  useEffect(() => {
    live.current = true;
    void skills
      .get()
      .then((d) => {
        if (live.current) setDictionary(d);
      })
      .catch(fail);
    void load();
    const focus = () => void load();
    window.addEventListener("focus", focus);
    return () => {
      live.current = false;
      generation.current++;
      window.removeEventListener("focus", focus);
    };
  }, [skills, load, fail]);
  const linkedRoleChanged = useCallback((value: LinkedRole | null) => {
    if (value) {
      autoOpened.current = true;
      setRoleNotice("");
    }
    setLinkedRole(value);
  }, []);
  const fullRoleInput = useMemo(
    () => (linkedRole?.status === "ready" ? preparationFromJob(linkedRole.job, locale) : null),
    [linkedRole, locale],
  );
  function useLinkedRole(next: PacketInput, selected = false) {
    if (
      linkedRole?.status !== "ready" ||
      locked.current ||
      preparationJobId(location.search) !== linkedRole.job.id
    )
      return;
    resetForTarget(next);
    if (linkedRole.job.sources.some((source) => !source.isDemo)) setDraftRoleId(linkedRole.job.id);
    setLinkedRole(null);
    setRoleNotice(
      selected
        ? msg(
            "Selected requirements copied into your draft. Review the full posting before applying.",
          )
        : msg(
            "Public role text copied for review. Resume links, letter and checklist selections were reset. Nothing was saved or submitted.",
          ),
    );
  }
  const ownedTrackedRole =
    ready && trackedRole?.status === "ready" && trackedRole.ownerId === owner.current
      ? trackedRole
      : null;
  const trackedApplication = ownedTrackedRole?.id;
  const trackedResume = ownedTrackedRole?.resume;
  const linkedExternal =
    trackedRole?.kind === "external" &&
    (trackedRole.status !== "ready" || trackedRole.id !== hiddenExternalId)
      ? trackedRole
      : null;
  function useExternalRole() {
    if (
      linkedExternal?.status !== "ready" ||
      locked.current ||
      linkedExternal.ownerId !== owner.current ||
      preparationApplicationId(location.search) !== linkedExternal.id
    )
      return;
    resetForTarget({
      title: linkedExternal.title,
      company: linkedExternal.company,
      description: "",
      resumeVersionId: null,
      locale,
    });
    setHiddenExternalId(linkedExternal.id);
    setRoleNotice(msg("Title and company copied. Paste the job description to continue."));
  }
  function resetForTarget(next: PacketInput) {
    transferEpoch.current++;
    autoOpened.current = true;
    selected.current = null;
    keys.current.clear();
    setPortable(null);
    setTransferError("");
    setTransferNotice("");
    savedInput.current = null;
    previewBaseline.current = { letter: "", checked: [] };
    setDraftRoleId(null);
    setInput(next);
    setVersion(null);
    setRecord(null);
    setPlan(null);
    setLetter("");
    setChecked([]);
    setConfirmDelete(false);
    setError("");
  }
  async function run(task: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    generation.current++;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      fail(e);
    } finally {
      locked.current = false;
      if (live.current) setBusy(false);
    }
  }
  function accept(value: ApplicationPacket) {
    if (value.ownerId !== owner.current) {
      clear();
      throw new ApplicationError(
        "RF_UNAUTHORIZED",
        401,
        msg("Your account changed. Refresh the private tracker."),
      );
    }
    setRecords((current) => [value, ...current.filter((x) => x.id !== value.id)]);
    selected.current = value.id;
    setRecord(value);
  }
  function preview() {
    if (!dictionary) return;
    const parsed = packetInputSchema.safeParse({ ...input, locale });
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      const field = String(first.path[0]);
      const target =
        field === "title" ? titleRef : field === "company" ? companyRef : descriptionRef;
      setIssue({
        id: previewId,
        field,
        message: first.code === "too_small"
          ? msg("Enter a role title and at least 30 characters of job description.")
          : msg("Remove unsupported characters from this field and try again."),
      });
      showPacketSection(target.current);
      return;
    }
    if (!confirmPreview()) return;
    buildPacket(parsed.data, version);
  }
  function buildPacket(target: PacketInput, resume: ResumeVersion | null) {
    if (!dictionary) return;
    const result = preparePacket(target, resume, dictionary);
    savedInput.current = null;
    previewBaseline.current = { letter: result.draftLetter, checked: [] };
    setInput(target);
    setRequiredOnly(false);
    setPlan(result);
    setLetter(result.draftLetter);
    setChecked([]);
    setRecord(null);
    selected.current = null;
  }
  function select(value: ApplicationPacket) {
    if (!dictionary) return;
    setDraftRoleId(null);
    setInput(value.input);
    setVersion(value.resume);
    setRecord(value);
    selected.current = value.id;
    const result = preparePacket(value.input, value.resume, dictionary);
    const savedLetter = value.letter ?? result.draftLetter;
    savedInput.current = value.input;
    previewBaseline.current = { letter: savedLetter, checked: value.checked };
    setRequiredOnly(false);
    setPlan(result);
    setLetter(savedLetter);
    setChecked(value.checked);
    setConfirmDelete(false);
  }
  useEffect(() => {
    if (autoOpened.current || !ready || !dictionary) return;
    autoOpened.current = true;
    const params = new URLSearchParams(location.search);
    if (params.has("job") || params.has("application")) return;
    const id = params.get("record");
    const saved = records.find((item) => item.id === id);
    if (saved && !selected.current && !hasUnsavedNow.current()) select(saved);
  }, [ready, dictionary, records]);
  function updateTarget(value: Partial<PacketInput>) {
    selected.current = null;
    previewBaseline.current = { letter: "", checked: [] };
    if (value.title !== undefined || value.company !== undefined) setDraftRoleId(null);
    setInput((current) => ({ ...current, ...value }));
    setPlan(null);
    setLetter("");
    setChecked([]);
    setRecord(null);
    setConfirmDelete(false);
  }
  function change(value: Partial<PacketInput>) {
    if (confirmPreview()) updateTarget(value);
  }
  useEffect(() => setLetterNotice(""), [letter]);
  function downloadText(body: string, filename: string, mime = "text/plain;charset=utf-8") {
    const url = URL.createObjectURL(new Blob([body], { type: mime }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function exportPrivateDraft() {
    try {
      downloadText(
        serializePortableDraft(input, letter),
        "rolefoundry-private-draft.json",
        "application/json;charset=utf-8",
      );
      setTransferError("");
    } catch {
      setTransferError(
        msg("Build a valid preparation preview before downloading a private draft."),
      );
    }
  }
  async function readPrivateDraft(file: File) {
    const epoch = ++transferEpoch.current,
      startingOwner = owner.current;
    setPortable(null);
    setTransferError("");
    setTransferNotice("");
    try {
      if (file.size > portableDraftMaxBytes) throw Error();
      const draft = parsePortableDraft(await file.text());
      if (live.current && epoch === transferEpoch.current && startingOwner === owner.current)
        setPortable(draft);
    } catch {
      if (live.current && epoch === transferEpoch.current && startingOwner === owner.current)
        setTransferError(
          msg("This private draft file is invalid or too large. Your current draft is unchanged."),
        );
    }
  }
  function restorePrivateDraft() {
    if (!portable || !dictionary) return;
    const next = { ...portable.target, resumeVersionId: null };
    const result = preparePacket(next, null, dictionary);
    savedInput.current = null;
    previewBaseline.current = { letter: result.draftLetter, checked: [] };
    transferEpoch.current++;
    autoOpened.current = true;
    selected.current = null;
    keys.current.clear();
    setDraftRoleId(null);
    setInput(next);
    setVersion(null);
    setRecord(null);
    setRequiredOnly(false);
    setPlan(result);
    setLetter(portable.letter);
    setChecked([]);
    setConfirmDelete(false);
    setPortable(null);
    setTransferError("");
    setTransferNotice(
      msg("Draft restored locally. Resume links and checklist selections were reset."),
    );
  }
  async function copyLetter() {
    try {
      await navigator.clipboard.writeText(letter);
      setLetterNotice(msg("Draft copied. Review it before sending."));
    } catch {
      setLetterNotice(msg("Could not copy. Select the letter text and copy it manually."));
    }
  }
  function selectPlaceholder() {
    const field = letterRef.current;
    if (!field || field.disabled) return;
    // Read the displayed value so a restored CRLF draft uses the browser's offsets.
    const range = nextLetterPlaceholder(field.value, field.selectionEnd);
    if (!range) return;
    field.focus({ preventScroll: true });
    field.setSelectionRange(range.start, range.end);
    field.scrollIntoView({ block: "center" });
  }
  const placeholders = letterPlaceholderCount(letter);
  function showExcerpt(start: number, end: number) {
    const field = descriptionRef.current;
    if (!field) return;
    // Browsers represent CRLF pairs in textareas as a single LF.
    const offset = (position: number) =>
      input.description.slice(0, position).replace(/\r\n/g, "\n").length;
    field.focus();
    field.setSelectionRange(offset(start), offset(end));
    field.scrollIntoView({ block: "center" });
  }
  const visibleRequirements =
    plan?.requirements.filter((item) => !requiredOnly || item.priority === "mandatory") ?? [];
  function exportPacket() {
    if (!plan) return;
    const body = [
      `# ${input.title}`,
      input.company,
      ...plan.requirements.map(
        (r) =>
          `\n${r.priority ? (r.priority === "mandatory" ? t("Mandatory") : t("Preferred")) + "\n" : ""}> ${r.text}\n${r.factIds
            .map((id) => {
              const fact = plan.relevantFacts.find((f) => f.id === id);
              return fact ? `[${fact.state}] ${fact.text}` : "";
            })
            .join("\n")}`,
      ),
      "\n---\n",
      letter,
      ...packetChecks.map((id) => `${checked.includes(id) ? "[x]" : "[ ]"} ${t(checkLabels[id])}`),
    ].join("\n");
    downloadText(body, "application-preparation.txt");
  }
  return (
    <div className="preparation-workspace">
      <PageHeading
        eyebrow={t("Applications")}
        title={t("Application preparation")}
        description={t(
          "Paste a job description. Turn confirmed resume facts into a focused preparation packet.",
        )}
        action={
          <Link
            className="button secondary"
            prefetch={false}
            href={
              trackedApplication
                ? `/applications/?application=${trackedApplication}`
                : "/applications/"
            }
          >
            {trackedApplication ? t("Back to tracked application") : t("Applications")}
          </Link>
        }
      />
      <p className="notice">
        {t("Private preparation only. Nothing is sent to an employer or an AI provider.")}
      </p>
      {guest && (
        <p className="notice" role="status">
          {t(
            "Preview a pasted JD without an account. Sign in when you want to save your preparation.",
          )}{" "}
          <Link href="/account/">{t("Account & privacy")}</Link>
        </p>
      )}
      {error && (
        <p role="alert" className="notice">
          {t(error)} {!ready && <Link href="/account/">{t("Account & privacy")}</Link>}
        </p>
      )}
      {catalog && (
        <Suspense fallback={null}>
          <PreparationRoleRequest catalog={catalog} onChange={linkedRoleChanged} />
        </Suspense>
      )}
      {linkedRole && (
        <section className="panel">
          <h2>{t("Prepare from a public role")}</h2>
          {linkedRole.status === "loading" ? (
            <p role="status">{t("Loading the current public role…")}</p>
          ) : linkedRole.status === "error" ? (
            <p role="alert">
              {t(
                "This public role could not be loaded. You can paste a JD instead. Your current draft is unchanged.",
              )}
            </p>
          ) : (
            <>
              <h3 lang="en">{linkedRole.job.title}</h3>
              <p>{linkedRole.job.company}</p>
              {fullRoleInput ? (
                <p>
                  {t(
                    "Use this published role to replace your current draft? The original text and source links will be copied for review. Resume links, letter and checklist selections will be reset.",
                  )}
                </p>
              ) : (
                <PreparationRequirements
                  key={linkedRole.job.versionId}
                  job={linkedRole.job}
                  busy={busy}
                  onUse={(next) => useLinkedRole(next, true)}
                />
              )}
              <div className="button-row">
                {fullRoleInput && (
                  <button
                    className="button secondary"
                    disabled={busy}
                    onClick={() => useLinkedRole(fullRoleInput)}
                  >
                    {t("Use this role")}
                  </button>
                )}
                <Link className="text-link" prefetch={false} href={`/roles/${linkedRole.job.id}/`}>
                  {t("Review public role")}
                </Link>
                <button
                  className="button secondary"
                  disabled={busy}
                  onClick={() => setLinkedRole(null)}
                >
                  {t("Cancel")}
                </button>
              </div>
            </>
          )}
        </section>
      )}
      <Suspense fallback={null}>
        <TrackedPreparationRequest
          applications={applications}
          ownerId={ready ? owner.current : null}
          unavailable={!ready && (guest || Boolean(error))}
          onChange={setTrackedRole}
        />
      </Suspense>
      {ownedTrackedRole?.kind === "catalog" && ownedTrackedRole.canStudy && (
        <p>
          <Link
            className="text-link"
            prefetch={false}
            href={`/applications/?application=${ownedTrackedRole.id}#${applicationStudyId}`}
          >
            {t("Continue this role’s study plan")}
          </Link>
        </p>
      )}
      {linkedExternal && (
        <section className="panel">
          <h2>{t("Prepare from a tracked external role")}</h2>
          {linkedExternal.status === "ready" ? (
            <>
              <h3>{linkedExternal.title}</h3>
              <p>{linkedExternal.company}</p>
              <p>
                {t(
                  "Use the title and company to replace your current draft. Then paste the job description.",
                )}
              </p>
              <div className="button-row">
                <button className="button secondary" disabled={busy} onClick={useExternalRole}>
                  {t("Use this role")}
                </button>
                <button
                  className="button secondary"
                  disabled={busy}
                  onClick={() => setHiddenExternalId(linkedExternal.id)}
                >
                  {t("Cancel")}
                </button>
              </div>
            </>
          ) : linkedExternal.status === "loading" ? (
            <p role="status">{t("Looking up your tracked role…")}</p>
          ) : (
            <p role="alert">
              {t("This tracked role is unavailable. You can enter a role manually.")}
            </p>
          )}
        </section>
      )}
      {roleNotice && (
        <p className="notice" role="status">
          {t(roleNotice)}
        </p>
      )}
      <details className="panel preparation-transfer">
        <summary>{t("Continue a private draft later")}</summary>
        <p className="muted">
          {t(
            "The file contains your JD and edited letter. It excludes resume versions, saved record IDs and checklist results. Files are read in this browser and are not uploaded.",
          )}
        </p>
        <div className="button-row">
          <button
            className="button secondary"
            disabled={busy || !plan}
            onClick={exportPrivateDraft}
          >
            {t("Download private draft")}
          </button>
          <label>
            {t("Restore private draft")}
            <input
              type="file"
              accept=".json,application/json"
              disabled={busy || !dictionary}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void readPrivateDraft(file);
              }}
            />
          </label>
        </div>
        {portable && (
          <div className="notice">
            <h3>{portable.target.title}</h3>
            <p>
              {t(
                "Replace the current draft with this file? Resume links and checklist selections will be reset.",
              )}
            </p>
            <div className="button-row">
              <button
                className="button secondary"
                disabled={busy || !dictionary}
                onClick={restorePrivateDraft}
              >
                {t("Replace current draft")}
              </button>
              <button
                className="button secondary"
                onClick={() => {
                  transferEpoch.current++;
                  setPortable(null);
                }}
              >
                {t("Cancel")}
              </button>
            </div>
          </div>
        )}
        {transferError && (
          <p className="notice" role="alert">
            {t(transferError)}
          </p>
        )}
        {transferNotice && (
          <p className="notice" role="status">
            {t(transferNotice)}
          </p>
        )}
      </details>
      <div className="preparation-columns">
        <section className="panel preparation-input">
          <h2>{t("Target role")}</h2>
          {catalog && !linkedRole && !trackedRole && !record && !plan && !portable && !hasUnsaved() &&
            !input.title && !input.company && !input.description && !input.resumeVersionId && (
              <PacketPicker
                catalog={catalog}
                busy={busy || !dictionary}
                onPreview={(job, next) => {
                  if (locked.current || !dictionary || hasUnsavedNow.current()) return;
                  resetForTarget(next);
                  setDraftRoleId(job.id);
                  buildPacket(next, null);
                }}
              />
            )}
          {draftRoleId &&
            !trackedApplication &&
            process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && (
              <p>
                <Link
                  className="text-link"
                  href={`/applications/?job=${draftRoleId}`}
                  prefetch={false}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("Open in application tracker")}
                  <span className="sr-only"> · {t("Opens in a new tab")}</span>
                </Link>
              </p>
            )}
          <label>
            {t("Role title")}
            <input
              ref={titleRef}
              {...fieldValidity("title")}
              maxLength={200}
              value={input.title}
              disabled={busy}
              onChange={(e) => change({ title: e.target.value })}
            />
          </label>
          {fieldAlert("title")}
          <label>
            {t("Company")}
            <input
              ref={companyRef}
              {...fieldValidity("company")}
              maxLength={200}
              value={input.company}
              disabled={busy}
              onChange={(e) => change({ company: e.target.value })}
            />
          </label>
          {fieldAlert("company")}
          <label>
            {t("Job description")}
            <textarea
              ref={descriptionRef}
              {...fieldValidity("description")}
              aria-label={t("Job description")}
              rows={12}
              maxLength={20000}
              value={input.description}
              disabled={busy}
              onChange={(e) => change({ description: e.target.value })}
            />
          </label>
          {fieldAlert("description")}
          <label>
            {t("Confirmed resume version")}
            <select
              aria-label={t("Confirmed resume version")}
              value={input.resumeVersionId ?? ""}
              disabled={busy || !ready}
              onChange={(e) => {
                const id = e.target.value;
                if (!confirmPreview()) return;
                void run(async () => {
                  const v = id ? await resumes.version(id) : null;
                  setVersion(v);
                  updateTarget({ resumeVersionId: v?.id ?? null });
                });
              }}
            >
              <option value="">{t("Prepare without a resume")}</option>
              {trackedResume && (
                <optgroup label={t("Resume selected in tracker")}>
                  <option value={trackedResume.id}>
                    {trackedResume.filename} · v{trackedResume.version}
                  </option>
                </optgroup>
              )}
              {version &&
                version.id !== trackedResume?.id &&
                !choices.data.some((choice) => choice.id === version.id) && (
                  <option value={version.id}>
                    {t("Confirmed version {version}", { version: version.version })}
                  </option>
                )}
              {choices.data
                .filter((choice) => choice.id !== trackedResume?.id)
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.filename} · v{r.version}
                  </option>
                ))}
            </select>
          </label>
          {ownedTrackedRole?.workSampleUrl && (
            <p>
              <a
                className="text-link"
                href={ownedTrackedRole.workSampleUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("Open saved work sample")}
                <span className="sr-only"> · {t("Opens in a new tab")}</span>
              </a>
            </p>
          )}
          {choices.nextCursor && (
            <button
              className="button secondary"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const next = await applications.resumeChoices(choices.nextCursor!);
                  setChoices((current) => ({
                    data: [...current.data, ...next.data],
                    nextCursor: next.nextCursor,
                  }));
                })
              }
            >
              {t("Load more")}
            </button>
          )}
          <p className="muted">
            {t("Without a confirmed resume, the packet contains prompts to fill in yourself.")}
          </p>
          <button className="button primary" disabled={busy || !dictionary} onClick={preview}>
            {t("Build preparation packet")}
          </button>
        </section>
        <aside className="panel">
          <h2>{t("Saved preparation packets")}</h2>
          <p className="muted">
            {t("Up to 50 private packets. Deleting a linked resume also deletes its packets.")}
          </p>
          <button className="button secondary" disabled={busy} onClick={() => void load()}>
            {t("Refresh")}
          </button>
          <ul className="preparation-saved">
            {records.map((x) => (
              <li key={x.id}>
                <button
                  className="button secondary"
                  disabled={busy || !dictionary}
                  onClick={() => {
                    if (confirmLeave()) select(x);
                  }}
                >
                  {x.input.title}
                  <span className="muted">{x.input.company}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </div>
      {plan && (
        <section className="panel preparation-result">
          <h2 ref={results} tabIndex={-1}>{t("Requirements and evidence")}</h2>
          <div className="packet-jumps" role="group" aria-label={t("Preparation shortcuts")}>
            {visibleRequirements.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const panel = document.getElementById("packet-rehearsal");
                  if (!(panel instanceof HTMLDetailsElement)) return;
                  panel.open = true;
                  showPacketSection(panel.querySelector("summary"));
                }}
              >
                {t("Oral practice")}
              </button>
            )}
            {topics && dictionary && (
              <button type="button" onClick={() => showPacketSection(document.getElementById("packet-learning"))}>
                {t("Study options")}
              </button>
            )}
            <button type="button" onClick={() => showPacketSection(document.getElementById("packet-letter"))}>
              {t("Draft letter")}
            </button>
            <button type="button" onClick={() => showPacketSection(document.getElementById("packet-checks"))}>
              {t("Final checks")}
            </button>
          </div>
          <p className="muted">
            {t(
              "Keyword overlap suggests relevance, not proven ability. Review up to 20 source excerpts; long lines are shortened.",
            )}
          </p>
          {plan.omittedLines > 0 && (
            <p className="muted">
              {t("Additional source lines not shown: {n}", { n: plan.omittedLines })}{" "}
              {t("Explicitly required and preferred items take priority when space is limited.")}
            </p>
          )}
          <ApplicationMentions
            key={`conditions-${previewId}`}
            description={input.description}
            busy={busy}
            locate={showExcerpt}
          />
          {plan.requirements.some((r) => r.priority === "mandatory") && (
            <label className="preparation-check">
              <input
                type="checkbox"
                checked={requiredOnly}
                onChange={(event) => setRequiredOnly(event.target.checked)}
              />
              {t("Show only required items in this preview ({count})", {
                count: plan.requirements.filter((r) => r.priority === "mandatory").length,
              })}
            </label>
          )}
          {catalog && (
            <PreparationScenarios
              key={`scenarios-${previewId}`}
              requirements={visibleRequirements}
              locate={showExcerpt}
              busy={busy}
            />
          )}
          {catalog && dictionary && (
            <RelatedJobSearch
              key={`roles-${previewId}`}
              catalog={catalog}
              dictionary={dictionary}
              requirements={plan.requirements}
              requiredOnly={requiredOnly}
              originId={draftRoleId}
            />
          )}
          {dictionary && !version && (
            <ResumeExamples key={`examples-${previewId}`} dictionary={dictionary} requirements={plan.requirements}
              requiredOnly={requiredOnly} dirty={examplesDirty} />
          )}
          <RequirementRehearsal
            key={`rehearsal-${previewId}-${requiredOnly}`}
            ref={rehearse}
            requirements={visibleRequirements}
            catalog={Boolean(catalog)}
          />
          <div className="preparation-evidence">
            {visibleRequirements.map((r) => (
              <article key={r.start}>
                <div className="preparation-excerpt-actions">
                  {r.priority && (
                    <span className="tag">
                      {r.priority === "mandatory" ? t("Mandatory") : t("Preferred")}
                    </span>
                  )}
                  <button
                    type="button"
                    className="text-link"
                    id={`rehearse-excerpt-${r.start}`}
                    disabled={busy}
                    onClick={() => rehearse.current?.(r.start)}
                  >
                    {t("Practice this requirement")}
                  </button>
                  <button
                    type="button"
                    className="text-link"
                    disabled={busy}
                    onClick={() => showExcerpt(r.start, r.end)}
                  >
                    {t("Locate in job description")}
                  </button>
                </div>
                <blockquote>{r.text}</blockquote>
                {r.factIds.length ? (
                  r.factIds.map((id) => {
                    const fact = plan.relevantFacts.find((f) => f.id === id)!;
                    return (
                      <div key={id}>
                        <p>{fact.text}</p>
                        <span className="tag">
                          {fact.state === "learning"
                            ? t("Learning goal")
                            : fact.state === "in-progress"
                              ? t("In progress")
                              : fact.state === "completed"
                                ? t("Owner-reported complete")
                                : t("Owner-confirmed statement")}
                        </span>
                      </div>
                    );
                  })
                ) : (
                  <p className="muted">
                    {t("No matching confirmed fact. Add a truthful example or plan practice.")}
                  </p>
                )}
              </article>
            ))}
          </div>
          {topics && dictionary && (
            <PreparationLearning plan={plan} dictionary={dictionary} suggestions={topics} />
          )}
          <h3>{t("Resume focus")}</h3>
          <p>
            {t("Consider moving these relevant facts earlier. Your saved resume is unchanged.")}
          </p>
          <ol>
            {plan.relevantFacts.map((f) => (
              <li key={f.id}>{f.text}</li>
            ))}
          </ol>
          <label>
            {t("Editable cover-letter draft")}
            <textarea
              ref={letterRef}
              id="packet-letter"
              aria-label={t("Editable cover-letter draft")}
              rows={12}
              maxLength={12000}
              value={letter}
              disabled={busy}
              onChange={(e) => setLetter(e.target.value)}
            />
          </label>
          <p className="muted">
            {t(
              "This is a template using completed, confirmed facts. Review names, claims and placeholders before use.",
            )}
          </p>
          {placeholders > 0 && (
            <div className="notice">
              <p role="status">
                {t("{n} known template placeholders remain. Replace them before sending.", {
                  n: placeholders,
                })}
              </p>
              <button
                className="button secondary"
                type="button"
                disabled={busy}
                onClick={selectPlaceholder}
              >
                {t("Select next placeholder")}
              </button>
            </div>
          )}
          <LetterReview
            key={previewId}
            field={letterRef}
            letter={letter}
            company={input.company}
            title={input.title}
            version={version}
            busy={busy}
          />
          <div className="button-row">
            <button
              className="button secondary"
              disabled={busy || !letter.trim()}
              onClick={() => void copyLetter()}
            >
              {t("Copy draft letter")}
            </button>
            <button
              className="button secondary"
              disabled={busy || !letter.trim()}
              onClick={() => downloadText(letter, "cover-letter.txt")}
            >
              {t("Download letter only")}
            </button>
          </div>
          {letterNotice && (
            <p className="notice" role="status">
              {t(letterNotice)}
            </p>
          )}
          <fieldset id="packet-checks" tabIndex={-1} disabled={busy}>
            <legend>{t("Preparation checklist")}</legend>
            {packetChecks.map((id) => (
              <label key={id} className="preparation-check">
                <input
                  type="checkbox"
                  checked={checked.includes(id)}
                  onChange={(e) =>
                    setChecked((current) =>
                      e.target.checked ? [...current, id] : current.filter((x) => x !== id),
                    )
                  }
                />
                {t(checkLabels[id])}
              </label>
            ))}
          </fieldset>
          <div className="button-row">
            <button
              className="button primary"
              disabled={busy || !ready}
              onClick={() =>
                void run(async () => {
                  const page = await packets.list();
                  if (page.ownerId !== owner.current) {
                    clear();
                    owner.current = page.ownerId;
                    hadOwner.current = true;
                    setGuest(false);
                    throw new ApplicationError(
                      "RF_UNAUTHORIZED",
                      401,
                      msg("Your account changed. Refresh the private tracker."),
                    );
                  }
                  let value = record;
                  if (!value) {
                    const encoded = JSON.stringify(input);
                    const key = keys.current.get(encoded) ?? crypto.randomUUID();
                    keys.current.set(encoded, key);
                    value = await packets.create(input, key);
                    accept(value);
                  }
                  accept(
                    await packets.edit(value.id, {
                      expectedRevision: value.revision,
                      letter,
                      checked: checked as ApplicationPacket["checked"],
                    }),
                  );
                  savedInput.current = input;
                  previewBaseline.current = { letter, checked };
                })
              }
            >
              {t("Save preparation")}
            </button>
            <button className="button secondary" disabled={busy} onClick={exportPacket}>
              {t("Download preparation")}
            </button>
            {record && (
              <button
                className="button secondary"
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
              >
                {t("Delete preparation")}
              </button>
            )}
          </div>
          {confirmDelete && record && (
            <div className="notice">
              <p>{t("Delete this private packet and its edited letter?")}</p>
              <button
                className="button primary"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const id = record.id;
                    await packets.remove(id, record.revision);
                    setRecords((current) => current.filter((x) => x.id !== id));
                    selected.current = null;
                    savedInput.current = input;
                    previewBaseline.current = { letter: "", checked: [] };
                    setRecord(null);
                    setPlan(null);
                    setLetter("");
                    setChecked([]);
                    setConfirmDelete(false);
                  })
                }
              >
                {t("Confirm deletion")}
              </button>
              <button className="button secondary" onClick={() => setConfirmDelete(false)}>
                {t("Cancel")}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
