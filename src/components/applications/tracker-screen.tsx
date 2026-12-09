"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { GuardedLink as Link, useNavigationCheck } from "../ui/navigation-guard";
import { PageHeading } from "../ui/page-heading";
import { msg, useI18n } from "@/lib/i18n";
import { ApplicationError } from "@/modules/platform/errors";
import { downloadFile } from "@/lib/download-file";
import { applicationPipelineCsv } from "@/modules/applications/export";
import { applicationSearchSchema, applicationStages, uuid } from "@/modules/applications/model";
import type {
  Application,
  ApplicationSearch,
  ResumeChoicePage,
} from "@/modules/applications/model";
import type { ApplicationClient } from "@/modules/applications/ports";
import type { CatalogClient } from "@/modules/jobs/ports";
import type { PublishedJob } from "@/modules/jobs/model";
import { roleSignInHref } from "@/modules/jobs/role-signin";
import {
  applicationStudyId,
  applicationWorkSampleId,
  followUpAnchor,
  hasTrackedRoleStudy,
  mergeApplication,
  mergeApplications,
  nextOpenFollowUp,
} from "@/modules/applications/record-state";
import {
  externalRoleDraftFromHash,
  externalTrackerSignIn,
  externalTrackerContext,
} from "@/modules/applications/external-entry";
import { ExternalApplicationForm } from "./external-form";
import { ApplicationInterviewActions } from "./interview-actions";
import { ApplicationEditor } from "./application-editor";
import { RecruiterMessageDraft } from "./message-draft";
import { FollowUps } from "./follow-ups";
import { jobSearchHref } from "@/modules/jobs/search-link";
import { widerJobSearch } from "@/modules/jobs/search-recovery";
import { EmployerCheckStatus } from "../jobs/employer-check-status";
import { EventHistory } from "./event-history";
import { studySkillParam } from "@/modules/learning/role-study-link";
import { TrackedRoleStudy } from "./tracked-role-study";
type Props = { client: ApplicationClient; catalog: CatalogClient; catalogEnabled: boolean };
export function ApplicationTrackerScreen({ client, catalog, catalogEnabled }: Props) {
  const { t, locale } = useI18n();
  // Error and notice state hold English keys (or server messages), translated when rendered.
  const [records, setRecords] = useState<Application[]>([]),
    [record, setRecord] = useState<Application | null>(null),
    [linkedTask, setLinkedTask] = useState<{
      application: string;
      task: string;
      destination: "study" | "followup";
    } | null>(null),
    [cursor, setCursor] = useState<string | null>(null),
    [searchDraft, setSearchDraft] = useState({ q: "", stage: "" }),
    [choices, setChoices] = useState<ResumeChoicePage>({ data: [], nextCursor: null }),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [privateReady, setPrivateReady] = useState(false),
    [jobs, setJobs] = useState<PublishedJob[]>([]),
    [jobCursor, setJobCursor] = useState<string | null>(null),
    [jobId, setJobId] = useState(""),
    [removeConfirm, setRemoveConfirm] = useState(false),
    [notice, setNotice] = useState(""),
    [exporting, setExporting] = useState(false),
    [exportNotice, setExportNotice] = useState(""),
    [catalogNotice, setCatalogNotice] = useState(""),
    [externalEntry, setExternalEntry] = useState<ReturnType<typeof externalTrackerContext>>({
      adding: false,
      catalogQuery: null,
      prefill: null,
    }),
    [signInHref, setSignInHref] = useState("/account/");
  const activeId = useRef<string | null>(null),
    linkedRole = useRef<string | null>(null),
    appliedSearch = useRef<ApplicationSearch>({}),
    currentOwner = useRef<string | null>(null),
    deleted = useRef(new Set<string>()),
    epoch = useRef(0),
    live = useRef(true),
    mutationBusy = useRef(false),
    keys = useRef(new Map<string, string>());
  const edited = useRef<{ id: string; ownerId: string; dirty: boolean } | null>(null);
  const followUpDraft = useRef<typeof edited.current>(null);
  const recruiterDraft = useRef<typeof edited.current>(null);
  const externalDraft = useRef(false);
  const reportDirty = useCallback((id: string, ownerId: string, dirty: boolean) => {
    if (id === activeId.current && ownerId === currentOwner.current)
      edited.current = { id, ownerId, dirty };
  }, []);
  const hasUnsaved = () =>
    [edited.current, followUpDraft.current, recruiterDraft.current].some(
      (draft) =>
        draft?.dirty && draft.id === activeId.current && draft.ownerId === currentOwner.current,
    );
  function confirmLeave(includeExternal = false) {
    return (
      (!hasUnsaved() && !(includeExternal && externalDraft.current)) ||
      window.confirm(t("Your application changes have not been saved. Leave this draft?"))
    );
  }
  useNavigationCheck(() => confirmLeave(true));
  useEffect(() => {
    const leave = (event: BeforeUnloadEvent) => {
      if (hasUnsaved() || externalDraft.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, []);
  const failed = useCallback((problem: unknown) => {
    if (!live.current) return;
    if (problem instanceof ApplicationError && [401, 403].includes(problem.status)) {
      epoch.current++;
      activeId.current = null;
      followUpDraft.current = null;
      recruiterDraft.current = null;
      externalDraft.current = false;
      setLinkedTask(null);
      edited.current = null;
      setRecord(null);
      setRecords([]);
      setCursor(null);
      appliedSearch.current = {};
      setSearchDraft({ q: "", stage: "" });
      setChoices({ data: [], nextCursor: null });
      setPrivateReady(false);
    }
    setError(
      problem instanceof ApplicationError
        ? problem.message
        : msg("The tracker is temporarily unavailable. Retry without changing your draft."),
    );
  }, []);
  const accept = useCallback(
    (value: Application, select = false) => {
      if (!live.current || deleted.current.has(value.id)) return;
      if (currentOwner.current !== value.ownerId) {
        failed(
          new ApplicationError(
            "RF_UNAUTHORIZED",
            401,
            msg("Your account changed. Refresh the private tracker."),
          ),
        );
        return;
      }
      const search = appliedSearch.current;
      setRecords((current) => {
        if (search.stage && value.stage !== search.stage)
          return current.filter((item) => item.id !== value.id);
        if ((search.q || search.stage) && !current.some((item) => item.id === value.id))
          return current;
        return mergeApplications(current, [value], deleted.current);
      });
      if (select) {
        const url = new URL(location.href);
        if (activeId.current !== value.id) {
          edited.current = null;
          followUpDraft.current = null;
          recruiterDraft.current = null;
          setLinkedTask(null);
          url.searchParams.delete("followup");
          if (url.searchParams.get("application") !== value.id)
            url.searchParams.delete(studySkillParam);
          if (url.hash.startsWith("#application-follow-up-")) url.hash = "";
          if (
            [`#${applicationStudyId}`, `#${applicationWorkSampleId}`].includes(url.hash) &&
            url.searchParams.get("application") !== value.id
          )
            url.hash = "";
        }
        activeId.current = value.id;
        if (url.searchParams.has("add") && externalRoleDraftFromHash(url.hash)) url.hash = "";
        url.searchParams.delete("add");
        url.searchParams.set("application", value.id);
        history.replaceState(null, "", url);
        setRemoveConfirm(false);
        setRecord(value);
      } else if (activeId.current === value.id)
        setRecord((current) => mergeApplication(current, value));
    },
    [failed],
  );
  const load = useCallback(async () => {
    if (mutationBusy.current) return;
    const generation = ++epoch.current;
    try {
      let search = appliedSearch.current;
      let page = await client.list(undefined, search);
      if (!live.current || generation !== epoch.current) return;
      if (currentOwner.current && currentOwner.current !== page.ownerId) {
        externalDraft.current = false;
        activeId.current = null;
        followUpDraft.current = null;
        recruiterDraft.current = null;
        setLinkedTask(null);
        edited.current = null;
        setRecord(null);
        setRecords([]);
        setCursor(null);
        setSearchDraft({ q: "", stage: "" });
        appliedSearch.current = {};
        setChoices({ data: [], nextCursor: null });
        keys.current.clear();
        deleted.current.clear();
        if (search.q || search.stage) {
          search = {};
          page = await client.list();
          if (!live.current || generation !== epoch.current) return;
        }
      }
      currentOwner.current = page.ownerId;
      setRecords((current) =>
        mergeApplications(
          page.data,
          search.q || search.stage ? [] : current.filter((item) => item.id === activeId.current),
          deleted.current,
        ),
      );
      setCursor(page.nextCursor);
      setPrivateReady(true);
      setError("");
      if (activeId.current) {
        const id = activeId.current;
        try {
          const value = await client.find(id);
          if (generation === epoch.current && activeId.current === id) accept(value);
        } catch (problem) {
          if (
            problem instanceof ApplicationError &&
            problem.status === 404 &&
            generation === epoch.current
          ) {
            deleted.current.add(id);
            activeId.current = null;
            followUpDraft.current = null;
            recruiterDraft.current = null;
            edited.current = null;
            setRecord(null);
            setRecords((current) => current.filter((item) => item.id !== id));
          } else throw problem;
        }
      }
      if (!activeId.current && linkedRole.current) {
        const job = linkedRole.current;
        const value = await client.findByRole(job);
        if (!live.current || generation !== epoch.current || activeId.current) return;
        linkedRole.current = null;
        if (value?.jobId === job) accept(value, true);
      }
      const references = await client.resumeChoices();
      if (generation === epoch.current && live.current) setChoices(references);
    } catch (problem) {
      if (generation === epoch.current) failed(problem);
    } finally {
      if (live.current) setLoading(false);
    }
  }, [client, accept, failed]);
  useEffect(() => {
    live.current = true;
    const query = new URLSearchParams(location.search);
    const syncExternalEntry = () => {
      if (!externalDraft.current)
        setExternalEntry(externalTrackerContext(location.search, location.hash));
    };
    syncExternalEntry();
    window.addEventListener("hashchange", syncExternalEntry);
    const selection = uuid.safeParse(query.get("application"));
    const job = uuid.safeParse(query.get("job"));
    const target = uuid.safeParse(query.get("followup"));
    linkedRole.current =
      !query.has("application") && query.getAll("job").length === 1 && job.success
        ? job.data.toLowerCase()
        : null;
    if (selection.success) {
      activeId.current = selection.data;
      if (
        query.getAll("application").length === 1 &&
        query.getAll("followup").length === 1 &&
        target.success
      )
        setLinkedTask({
          application: selection.data,
          task: target.data,
          destination: location.hash === `#${applicationStudyId}` ? "study" : "followup",
        });
    }
    void load();
    const focus = () => void load();
    window.addEventListener("focus", focus);
    return () => {
      live.current = false;
      epoch.current++;
      window.removeEventListener("focus", focus);
      window.removeEventListener("hashchange", syncExternalEntry);
    };
  }, [load]);
  useEffect(() => {
    if (!catalogEnabled) return;
    let active = true;
    const requested = new URLSearchParams(location.search).getAll("job");
    const id = uuid.safeParse(requested.length === 1 ? requested[0] : null);
    setSignInHref(id.success ? roleSignInHref(id.data, "tracking") : "/account/");
    void Promise.allSettled([
      catalog.list({ q: "", limit: 20 }),
      id.success ? catalog.find(id.data) : Promise.resolve(null),
    ]).then(([catalogResult, targetResult]) => {
      if (!active) return;
      const page = catalogResult.status === "fulfilled" ? catalogResult.value : null;
      const found = targetResult.status === "fulfilled" ? targetResult.value : null;
      const target = id.success && found?.id === id.data ? found : null;
      const available = page?.data ?? [];
      setJobs(target ? [target, ...available.filter((job) => job.id !== target.id)] : available);
      setJobCursor(page?.nextCursor ?? null);
      setJobId(target?.id ?? (requested.length ? "" : (available[0]?.id ?? "")));
      setCatalogNotice(
        requested.length && !target
          ? msg(
              "This linked role is unavailable. Choose another role or add an external application.",
            )
          : !page
            ? msg("Published roles could not be loaded. Existing tracker records remain available.")
            : "",
      );
    });
    return () => {
      active = false;
    };
  }, [catalog, catalogEnabled]);
  async function mutate(
    work: () => Promise<Application>,
    operation?: string,
    replaceSelection = false,
  ) {
    if (mutationBusy.current) return false;
    if (replaceSelection && !confirmLeave()) return false;
    mutationBusy.current = true;
    const generation = ++epoch.current;
    setBusy(true);
    setError("");
    setNotice("");
    let refreshMatches = false;
    try {
      const value = await work();
      if (!live.current || generation !== epoch.current) return false;
      accept(value, true);
      refreshMatches = Boolean(appliedSearch.current.q || appliedSearch.current.stage);
      if (operation) keys.current.delete(operation);
      return true;
    } catch (problem) {
      failed(problem);
      return false;
    } finally {
      mutationBusy.current = false;
      if (live.current) setBusy(false);
      if (refreshMatches && live.current) void load();
    }
  }
  function requestKey(operation: string) {
    if (!keys.current.has(operation)) keys.current.set(operation, crypto.randomUUID());
    return keys.current.get(operation)!;
  }
  async function select(id: string) {
    if (busy || mutationBusy.current) return;
    if (id !== activeId.current && !confirmLeave()) return;
    // This read disables editing while preserving focus-based owner revalidation.
    setBusy(true);
    const generation = ++epoch.current;
    setError("");
    setRemoveConfirm(false);
    try {
      const value = await client.find(id);
      if (generation === epoch.current) accept(value, true);
    } catch (problem) {
      failed(problem);
    } finally {
      if (live.current) setBusy(false);
    }
  }
  async function moreRecords() {
    if (!cursor || busy) return;
    const generation = epoch.current;
    setBusy(true);
    try {
      const page = await client.list(cursor, appliedSearch.current);
      if (!live.current || generation !== epoch.current) return;
      if (page.ownerId !== currentOwner.current) {
        failed(
          new ApplicationError(
            "RF_UNAUTHORIZED",
            401,
            msg("Your account changed. Refresh the private tracker."),
          ),
        );
        return;
      }
      setRecords((current) => mergeApplications(current, page.data, deleted.current));
      setCursor(page.nextCursor);
    } catch (problem) {
      failed(problem);
    } finally {
      setBusy(false);
    }
  }
  async function exportApplications() {
    const owner = currentOwner.current;
    if (!owner || exporting || busy || mutationBusy.current) return;
    const generation = epoch.current;
    const search = appliedSearch.current;
    const entries = new Map<string, Application>();
    setExporting(true);
    setExportNotice("");
    try {
      let next: string | undefined;
      // The tracker permits 500 records, returned in pages of 20.
      for (let pageIndex = 0; pageIndex < 26; pageIndex++) {
        const page = await client.list(next, search);
        if (!live.current || owner !== currentOwner.current) return;
        if (generation !== epoch.current) {
          setExportNotice(msg("The tracker changed during the export. Try downloading again."));
          return;
        }
        if (page.ownerId !== owner || page.data.some((row) => row.ownerId !== owner)) {
          failed(
            new ApplicationError(
              "RF_UNAUTHORIZED",
              401,
              msg("Your account changed. Refresh the private tracker."),
            ),
          );
          return;
        }
        for (const row of page.data) entries.set(row.id, row);
        if (!page.nextCursor) {
          if (!entries.size) {
            setExportNotice(msg("No tracked roles match these filters."));
            return;
          }
          downloadFile(
            "rolefoundry-application-tracker.csv",
            applicationPipelineCsv(
              [...entries.values()],
              [
                t("Role"),
                t("Company"),
                t("Stage"),
                t("Application cycle"),
                t("Date added (UTC)"),
                t("Next open follow-up"),
                t("Next follow-up time (UTC)"),
              ],
              t,
            ),
            "text/csv;charset=utf-8",
          );
          return;
        }
        next = page.nextCursor;
      }
      throw new Error("Incomplete application export");
    } catch (problem) {
      if (!live.current || owner !== currentOwner.current) return;
      if (problem instanceof ApplicationError && [401, 403].includes(problem.status))
        failed(problem);
      else setExportNotice(msg("The application CSV could not be downloaded. Try again."));
    } finally {
      if (live.current) setExporting(false);
    }
  }
  async function searchRecords(search: ApplicationSearch) {
    if (busy || mutationBusy.current) return;
    appliedSearch.current = search;
    setBusy(true);
    setRecords([]);
    setCursor(null);
    try {
      await load();
    } finally {
      if (live.current) setBusy(false);
    }
  }
  async function moreResumes() {
    if (!choices.nextCursor || busy) return;
    const generation = epoch.current;
    setBusy(true);
    try {
      const page = await client.resumeChoices(choices.nextCursor);
      if (!live.current || generation !== epoch.current) return;
      setChoices((current) => ({
        data: [...new Map([...current.data, ...page.data].map((item) => [item.id, item])).values()],
        nextCursor: page.nextCursor,
      }));
    } catch (problem) {
      failed(problem);
    } finally {
      setBusy(false);
    }
  }
  async function moreJobs() {
    if (!jobCursor || busy) return;
    setBusy(true);
    try {
      const page = await catalog.list({ q: "", limit: 20, cursor: jobCursor });
      setJobs((current) => [
        ...new Map([...current, ...page.data].map((item) => [item.id, item])).values(),
      ]);
      setJobCursor(page.nextCursor);
    } catch {
      setNotice(msg("Reload published roles if the catalog changed."));
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!record || mutationBusy.current) return;
    mutationBusy.current = true;
    epoch.current++;
    setBusy(true);
    try {
      await client.remove(record.id, record.revision);
      deleted.current.add(record.id);
      setRecords((current) => current.filter((item) => item.id !== record.id));
      setRecord(null);
      activeId.current = null;
      followUpDraft.current = null;
      recruiterDraft.current = null;
      edited.current = null;
      const url = new URL(location.href);
      url.searchParams.delete("application");
      url.searchParams.delete(studySkillParam);
      url.searchParams.delete("followup");
      if (url.hash.startsWith("#application-follow-up-")) url.hash = "";
      setLinkedTask(null);
      history.replaceState(null, "", url);
      setRemoveConfirm(false);
      setNotice(msg("The record, event history and follow-ups were deleted."));
    } catch (problem) {
      failed(problem);
    } finally {
      mutationBusy.current = false;
      setBusy(false);
    }
  }
  const nextFollowUp = record && nextOpenFollowUp(record.followUps);
  const showStudy = catalogEnabled && record && hasTrackedRoleStudy(record);
  const activeTask = record?.id === linkedTask?.application ? linkedTask : null;
  return (
    <>
      <PageHeading
        eyebrow={t("PRIVATE · MANUAL PROGRESS")}
        title={t("Keep your possibilities moving.")}
        description={t(
          "Track preparation, your reported applications and the next action. Visiting a source never changes a stage.",
        )}
        action={
          catalogEnabled &&
          externalEntry.catalogQuery && (
            <Link
              className="button secondary"
              prefetch={false}
              href={jobSearchHref(externalEntry.catalogQuery)}
            >
              {t("Back to this job search")}
            </Link>
          )
        }
      />
      {error && (
        <div role="alert" className="notice">
          {t(error)}{" "}
          <button className="button secondary" disabled={busy} onClick={() => void load()}>
            {t("Refresh private tracker")}
          </button>
        </div>
      )}
      {notice && (
        <p role="status" className="notice">
          {t(notice)}
        </p>
      )}
      {loading && <p role="status">{t("Loading private tracker…")}</p>}
      {!loading && !privateReady && (
        <section className="panel">
          <h2>{t("Sign in for your private tracker")}</h2>
          <p>{t("Your browser-local demo is not uploaded automatically.")}</p>
          <Link
            className="button primary"
            href={
              externalEntry.adding
                ? externalTrackerSignIn(externalEntry.catalogQuery, externalEntry.prefill)
                : signInHref
            }
          >
            {t("Account and sign in")}
          </Link>
        </section>
      )}
      {privateReady && (
        <>
          <section className="panel application-add">
            <h2>{t("Track a published role")}</h2>
            <p className="muted">
              {t(
                "This records preparation as Saved. A closed cycle stays closed until you explicitly create a new one.",
              )}
            </p>
            {catalogNotice && (
              <p className="notice" role="status">
                {t(catalogNotice)}
              </p>
            )}
            <label>
              {t("Published role")}
              <select
                aria-label={t("Role to track")}
                disabled={busy || !jobs.length}
                value={jobId}
                onChange={(event) => setJobId(event.target.value)}
              >
                {!jobId && (
                  <option value="">
                    {jobs.length ? t("Choose a published role") : t("No published roles available")}
                  </option>
                )}
                {jobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.title} · {job.company}
                  </option>
                ))}
              </select>
            </label>
            {jobCursor && (
              <button className="button secondary" disabled={busy} onClick={moreJobs}>
                {t("Show more published roles")}
              </button>
            )}
            <button
              className="button primary"
              disabled={busy || !jobId}
              onClick={() => {
                const op = `track:${jobId}`;
                void mutate(
                  () => client.track({ jobId }, requestKey(op)),
                  op,
                  record?.jobId !== jobId,
                );
              }}
            >
              {t("Track selected role")}
            </button>
          </section>
          <ExternalApplicationForm
            key={JSON.stringify([currentOwner.current, externalEntry.prefill])}
            initiallyOpen={externalEntry.adding}
            prefill={externalEntry.prefill}
            busy={busy}
            onDirtyChange={(dirty) => {
              externalDraft.current = dirty;
            }}
            onCreate={async (input) => {
              const op = `external:${JSON.stringify(input)}`;
              const saved = await mutate(
                () => client.trackExternal(input, requestKey(op)),
                op,
                true,
              );
              if (saved) setExternalEntry((current) => ({ ...current, prefill: null }));
              return saved;
            }}
          />
          {record && (
            <article
              className="application-detail"
              aria-label={t("Selected application record")}
              key={record.id}
            >
              <section className="panel">
                <h2>{record.title}</h2>
                <p>
                  {t("{company} · cycle {cycle} · {stage} · revision {revision}", {
                    company: record.company,
                    cycle: record.cycle,
                    stage:
                      record.stage === "Saved"
                        ? t("Preparation only")
                        : t("{stage} (user-reported)", { stage: t(record.stage) }),
                    revision: record.revision,
                  })}
                </p>
                <p className="muted">
                  {record.targetKind === "external" ? (
                    t("Private external target, entered by you. Availability has not been checked.")
                  ) : (
                    <>
                      {t("Saved job snapshot.")}{" "}
                      {record.available
                        ? t(
                            "The catalog currently has this role; verify availability at its source.",
                          )
                        : t(
                            "This listing is no longer available in the catalog. Your notes and history remain accessible.",
                          )}
                    </>
                  )}
                </p>
                <section
                  className="application-essentials"
                  aria-label={t("Application essentials")}
                >
                  <div className="button-row">
                    {!showStudy && <ApplicationInterviewActions links={record.interviewLinks} />}
                    {catalogEnabled &&
                      record.targetKind === "catalog" &&
                      record.available &&
                      record.jobId && (
                        <Link
                          className="text-link"
                          prefetch={false}
                          href={`/roles/${record.jobId}/`}
                        >
                          {t("Full role details and sources")}
                        </Link>
                      )}
                    {record.targetKind === "external" && record.externalUrl && (
                      <a
                        className="text-link"
                        href={record.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {t("Open your provided link ↗")}
                      </a>
                    )}
                    {record.resume && (
                      <Link
                        className="text-link"
                        prefetch={false}
                        href={`/resume/?version=${record.resume.id}`}
                      >
                        {t("View selected fixed resume version ↗")}
                      </Link>
                    )}
                  </div>
                  {nextFollowUp ? (
                    <p>
                      <strong>{t("Next open follow-up")}</strong>{" "}
                      <a className="text-link" href={`#${followUpAnchor(nextFollowUp.id)}`}>
                        {nextFollowUp.title}
                      </a>{" "}
                      ·{" "}
                      <time dateTime={nextFollowUp.dueAt}>
                        {new Date(nextFollowUp.dueAt).toLocaleString(locale, {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </time>
                      {Date.parse(nextFollowUp.dueAt) < Date.now() ? ` · ${t("Overdue")}` : ""}
                    </p>
                  ) : (
                    record.followUps.length < 50 && (
                      <a className="text-link" href={`#${followUpAnchor("new")}`}>
                        {t("Add a next action")}
                      </a>
                    )
                  )}
                </section>
                {catalogEnabled &&
                  record.targetKind === "catalog" &&
                  record.jobId &&
                  (!record.available ||
                    record.sources.some(
                      (source) => source.employerCheck?.status === "not-listed",
                    )) && (
                    <div className="button-row">
                      <Link
                        className="button secondary"
                        prefetch={false}
                        href={jobSearchHref(widerJobSearch())}
                      >
                        {t("Browse verified roles")}
                      </Link>
                      <Link
                        className="text-link"
                        prefetch={false}
                        href={`/warmup/?application=${record.id}`}
                      >
                        {t("Rehearse from the saved role")}
                      </Link>
                      <Link
                        className="text-link"
                        prefetch={false}
                        href={`/interviews/?application=${record.id}`}
                      >
                        {t("Mock interview from the saved role")}
                      </Link>
                    </div>
                  )}
                {record.targetKind === "external" && record.stage !== "Closed" && (
                  <div className="button-row">
                    <Link
                      className="button secondary"
                      prefetch={false}
                      href={`/prepare/?application=${record.id}`}
                    >
                      {t("Prepare for this role")}
                    </Link>
                    <Link
                      className="button secondary"
                      prefetch={false}
                      href={`/warmup/?application=${record.id}`}
                    >
                      {t("Practice for this role")}
                    </Link>
                    <Link
                      className="button secondary"
                      prefetch={false}
                      href={`/interviews/?application=${record.id}`}
                    >
                      {t("Mock interview for this role")}
                    </Link>
                  </div>
                )}
                {record.sources.map((source) => (
                  <div key={source.id}>
                    <strong>
                      {source.publisher} · {source.name}
                    </strong>
                    {source.isDemo && <p className="pill">{t("Fictional demonstration role")}</p>}
                    {source.available ? (
                      <a
                        className="text-link"
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {t("Visit original source ↗")}
                      </a>
                    ) : (
                      <p className="muted">{t("Historical source · current link unavailable")}</p>
                    )}
                    {source.employerCheck && <EmployerCheckStatus check={source.employerCheck} />}
                    {source.freshness === "uncertain" && (
                      <p className="muted">
                        {t(
                          "The saved source had uncertain availability. A failed check does not prove closure.",
                        )}
                      </p>
                    )}
                  </div>
                ))}
                <p className="muted">
                  {t(
                    "Opening a source does not submit an application. No automatic submission or outcome verification occurs.",
                  )}
                </p>
                {catalogEnabled &&
                  record.jobId &&
                  record.available &&
                  record.stage !== "Closed" && (
                    <div className="button-row">
                      <Link
                        className="button secondary"
                        prefetch={false}
                        href={`/prepare/?job=${record.jobId}&fromApplication=${record.id}`}
                      >
                        {t("Prepare for this role")}
                      </Link>
                    </div>
                  )}
                {record.stage === "Closed" && (
                  <button
                    className="button secondary"
                    disabled={busy || (record.targetKind !== "external" && !record.available)}
                    onClick={() => {
                      const op = `cycle:${record.id}:${record.revision}`;
                      void mutate(
                        () => client.newCycle(record.id, record.revision, requestKey(op)),
                        op,
                        true,
                      );
                    }}
                  >
                    {t("Start a new application cycle")}
                  </button>
                )}
              </section>
              {showStudy && record.jobId && (
                <TrackedRoleStudy
                  catalog={catalog}
                  applicationId={record.id}
                  jobId={record.jobId}
                  workSampleUrl={record.workSampleUrl}
                  interviewLinks={record.interviewLinks}
                  progress={{
                    applicationId: record.id,
                    value: record.studyProgress,
                    followUps: record.followUps,
                    initialDeadlineId:
                      activeTask?.destination === "study" ? activeTask.task : undefined,
                    busy,
                    update: (input) => void mutate(() => client.updateStudy(record.id, input)),
                  }}
                />
              )}
              <ApplicationEditor
                record={record}
                choices={choices}
                busy={busy}
                onMoreResumes={() => void moreResumes()}
                onSave={(input) => mutate(() => client.edit(record.id, input))}
                onDirtyChange={reportDirty}
              />
              <RecruiterMessageDraft
                record={record}
                busy={busy}
                onDirtyChange={(dirty) => {
                  if (record.id === activeId.current && record.ownerId === currentOwner.current)
                    recruiterDraft.current = { id: record.id, ownerId: record.ownerId, dirty };
                }}
              />
              <FollowUps
                record={record}
                busy={busy}
                onDirtyChange={(dirty) => {
                  if (record.id === activeId.current && record.ownerId === currentOwner.current)
                    followUpDraft.current = { id: record.id, ownerId: record.ownerId, dirty };
                }}
                targetId={activeTask?.destination === "followup" ? activeTask.task : undefined}
                onAdd={(input) => {
                  const op = `follow:${record.id}:${JSON.stringify(input)}`;
                  return mutate(() => client.addFollowUp(record.id, input, requestKey(op)), op);
                }}
                onEdit={(id, input) => mutate(() => client.editFollowUp(record.id, id, input))}
                onRemove={(id, revision) =>
                  mutate(() => client.removeFollowUp(record.id, id, revision))
                }
              />
              <EventHistory
                id={record.id}
                revision={record.revision}
                client={client}
                onError={failed}
              />
              <section className="panel">
                <h3>{t("Remove this private record")}</h3>
                <p>
                  {t(
                    "Deletes this cycle, its private notes, events and follow-ups. It does not delete the independent resume source.",
                  )}
                </p>
                {removeConfirm ? (
                  <div role="group" aria-label={t("Confirm application deletion")}>
                    <button className="button secondary" disabled={busy} onClick={remove}>
                      {t("Confirm record deletion")}
                    </button>
                    <button className="button secondary" onClick={() => setRemoveConfirm(false)}>
                      {t("Keep record")}
                    </button>
                  </div>
                ) : (
                  <button
                    className="button secondary"
                    disabled={busy}
                    onClick={() => setRemoveConfirm(true)}
                  >
                    {t("Delete this record")}
                  </button>
                )}
              </section>
            </article>
          )}
          <section className="panel" aria-label={t("Tracked roles")}>
            <h2>{t("Your tracked roles")}</h2>
            <form
              className="application-track-search"
              onSubmit={(event) => {
                event.preventDefault();
                const parsed = applicationSearchSchema.safeParse({
                  q: searchDraft.q,
                  stage: searchDraft.stage || undefined,
                });
                if (parsed.success) void searchRecords(parsed.data);
                else setError(msg("Use a shorter company or role search."));
              }}
            >
              <label>
                {t("Company or role")}
                <input
                  type="search"
                  autoComplete="off"
                  maxLength={200}
                  value={searchDraft.q}
                  onChange={(event) => setSearchDraft({ ...searchDraft, q: event.target.value })}
                />
              </label>
              <label>
                {t("Tracked role stage")}
                <select
                  value={searchDraft.stage}
                  onChange={(event) =>
                    setSearchDraft({ ...searchDraft, stage: event.target.value })
                  }
                >
                  <option value="">{t("All stages")}</option>
                  {applicationStages.map((stage) => (
                    <option key={stage} value={stage}>
                      {t(stage)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="button-row">
                <button className="button secondary" disabled={busy}>
                  {t("Search tracked roles")}
                </button>
                {(appliedSearch.current.q || appliedSearch.current.stage) && (
                  <button
                    type="button"
                    className="text-link"
                    disabled={busy}
                    onClick={() => {
                      setSearchDraft({ q: "", stage: "" });
                      void searchRecords({});
                    }}
                  >
                    {t("Clear tracked role filters")}
                  </button>
                )}
              </div>
            </form>
            <p>
              {records.length === 1
                ? t("{count} loaded record", { count: records.length })
                : t("{count} loaded records", { count: records.length })}
              {cursor ? ` · ${t("more history available")}` : ""}
            </p>
            <div className="button-row">
              <button
                type="button"
                className="button secondary"
                disabled={busy || exporting || !records.length}
                onClick={() => void exportApplications()}
              >
                {exporting ? t("Preparing application CSV…") : t("Download tracked roles (CSV)")}
              </button>
            </div>
            {records.length > 0 && (
              <p className="muted">
                {t(
                  "The CSV includes all matches for your applied filters, with stages and next follow-ups. Private notes and links are omitted.",
                )}
              </p>
            )}
            {exportNotice && <p role="status">{t(exportNotice)}</p>}
            {!busy && !records.length && (
              <p>
                {appliedSearch.current.q || appliedSearch.current.stage
                  ? t("No tracked roles match these filters.")
                  : t("Choose a role to begin a private record.")}
              </p>
            )}
            <div className="application-record-list">
              {records.map((item) => (
                <button
                  className="application-record-choice"
                  key={item.id}
                  aria-pressed={record?.id === item.id}
                  disabled={busy}
                  onClick={() => void select(item.id)}
                >
                  <strong>{item.title}</strong>
                  <span>
                    {t("{company} · cycle {cycle} · {stage}", {
                      company: item.company,
                      cycle: item.cycle,
                      stage: t(item.stage),
                    })}
                    {item.available ? "" : ` · ${t("listing unavailable")}`}
                  </span>
                </button>
              ))}
            </div>
            {cursor && (
              <button className="button secondary" disabled={busy} onClick={moreRecords}>
                {t("Show earlier tracked roles")}
              </button>
            )}
            <button className="text-link" disabled={busy} onClick={() => void load()}>
              {t("Refresh tracked roles")}
            </button>
          </section>
        </>
      )}
    </>
  );
}
