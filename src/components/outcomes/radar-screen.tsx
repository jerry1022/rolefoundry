"use client";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { GuardedLink as Link, useNavigationCheck } from "../ui/navigation-guard";
import { Radar, ArrowUpRight } from "lucide-react";
import { PageHeading } from "../ui/page-heading";
import { JobCard, levelLabels } from "../jobs/job-card";
import { JobDetails } from "../jobs/job-details";
import { RadarSavedSearches } from "./radar-saved-searches";
import { RadarGuestSignIn, RadarSearchOffer } from "./radar-search-offer";
import type { RadarCatalogSearch } from "@/modules/jobs/search-link";
import type { CatalogClient, BookmarkClient } from "@/modules/jobs/ports";
import { jobLevels, workplaces, type PublishedJob } from "@/modules/jobs/model";
import {
  publishedSkillRequirementIndex,
  requirementPracticeHref,
} from "@/modules/jobs/requirement-focus";
import { skillLabels, tracks } from "@/modules/skills/catalog";
import { localizedSkillName, skillLabel, type SkillEntry } from "@/modules/skills/model";
import type { SkillClient } from "@/modules/skills/ports";
import {
  countRadarMatches,
  emptyRadarPreferences,
  radarPreferencesSchema,
  refreshRadarCatalog,
  radarScanKey,
  shortlistJobs,
  type RadarClient,
  type RadarPreferences,
  type RadarState,
  type RadarField,
  type RadarSavedSearch,
  type RadarScanFilters,
} from "@/modules/outcomes/radar";
import { ApplicationError } from "@/modules/platform/errors";
import { externalTrackerHref } from "@/modules/applications/external-entry";
import { msg, useI18n } from "@/lib/i18n";
import "./preparation.css";
import "./radar.css";

const fieldLabels: Record<RadarField, string> = {
  track: msg("Career track"),
  "required-skill": msg("Required skill"),
  "preferred-skill": msg("Preferred skill"),
  workplace: msg("Workplace"),
  level: msg("Level"),
  location: msg("Location"),
  experience: msg("Experience"),
  salary: msg("Salary"),
  source: msg("Source verified in the past 7 days"),
  employer: msg("Employer posting found in the past 7 days"),
  "salary-disclosure": msg("Salary disclosed"),
  "work-authorization": msg("Work authorization details stated"),
};
function preferenceKey({ workplaces, levels, ...fields }: RadarPreferences) {
  return JSON.stringify({
    ...fields,
    workplaces: [...workplaces].sort(),
    levels: [...levels].sort(),
  });
}

function RadarSkillPractice({
  job,
  skill,
  priority,
}: {
  job: PublishedJob;
  skill: string;
  priority: "mandatory" | "preferred";
}) {
  const { t } = useI18n();
  const index = publishedSkillRequirementIndex(job, skill, priority);
  if (index === null) return null;
  return (
    <Link
      className="text-link"
      href={requirementPracticeHref(job, index)}
      prefetch={false}
      target="_blank"
      rel="noopener noreferrer"
    >
      {t("Practice {skill} for this role", { skill: t(skillLabel(skill)) })}
      <span className="sr-only"> · {t("Opens in a new tab")}</span>
    </Link>
  );
}

type NamedSearchAction =
  | { operation: "save-search"; searchId: string | null; name: string }
  | { operation: "delete-search"; searchId: string };

type CompletedScan =
  { result: Awaited<ReturnType<typeof refreshRadarCatalog>>; checkedAt: string } | { error: unknown };

function useRadarScans(catalog: CatalogClient, generation: number, filters: RadarScanFilters[]) {
  const requests = new Map<string, RadarScanFilters>();
  for (const { employerConfirmed, requiredSkill, preferredSkill } of filters) {
    const scan = { employerConfirmed, requiredSkill, preferredSkill };
    requests.set(radarScanKey(scan), scan);
  }
  const signature = JSON.stringify([...requests.values()]);
  const [snapshot, setSnapshot] = useState<{
    catalog: CatalogClient;
    generation: number;
    signature: string;
    scans: Map<string, CompletedScan>;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    const queue: RadarScanFilters[] = JSON.parse(signature);
    const scans = new Map<string, CompletedScan>();
    async function scanQueue() {
      while (queue.length && !controller.signal.aborted) {
        const filters = queue.shift()!;
        let scan: CompletedScan;
        try {
          const result = await refreshRadarCatalog(catalog, controller.signal, filters);
          scan = { result, checkedAt: new Date().toISOString() };
        } catch (error) {
          scan = { error };
        }
        if (controller.signal.aborted) return;
        scans.set(radarScanKey(filters), scan);
        setSnapshot({ catalog, generation, signature, scans: new Map(scans) });
      }
    }
    void scanQueue();
    void scanQueue();
    return () => controller.abort();
  }, [catalog, generation, signature]);
  return snapshot?.catalog === catalog &&
    snapshot.generation === generation &&
    snapshot.signature === signature
    ? snapshot.scans
    : undefined;
}

export function RadarScreen({
  catalog,
  bookmarks,
  radar,
  skills,
}: {
  catalog: CatalogClient;
  bookmarks: BookmarkClient;
  radar: RadarClient;
  skills: Pick<SkillClient, "get">;
}) {
  const { t, fmt, locale } = useI18n();
  const [draft, setDraft] = useState<RadarPreferences>(emptyRadarPreferences),
    [applied, setApplied] = useState(emptyRadarPreferences);
  const [accessResolved, setAccessResolved] = useState(false);
  const [state, setState] = useState<RadarState | null>(null);
  const [busy, setBusy] = useState(false),
    [limit, setLimit] = useState(10);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [selected, setSelected] = useState<PublishedJob | null>(null);
  const [saved, setSaved] = useState<Set<string>>(new Set()),
    [scan, setScan] = useState(0);
  const [dictionarySkills, setDictionarySkills] = useState<SkillEntry[] | null>(null);
  useEffect(() => {
    let active = true;
    void skills
      .get()
      .then((dictionary) => {
        if (active)
          setDictionarySkills(dictionary.skills.filter((skill) => skill.status === "active"));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [skills]);
  const skillOptions = (
    dictionarySkills?.map((skill) => ({
      id: skill.id,
      label: localizedSkillName(skill, locale),
    })) ?? Object.entries(skillLabels).map(([id, label]) => ({ id, label: t(label) }))
  ).sort((a, b) => a.label.localeCompare(b.label, locale));
  const draftSkill = draft.requiredSkill ?? draft.preferredSkill ?? "";
  const draftSkillPriority = draft.preferredSkill ? "preferred" : "mandatory";
  const scans = useRadarScans(catalog, scan, [
    applied,
    ...(state?.savedSearches ?? []).map((s) => s.preferences),
  ]);
  const activeScan = scans?.get(radarScanKey(applied));
  const activeSuccess = activeScan && "result" in activeScan ? activeScan : null;
  const checkedAt = activeSuccess?.checkedAt;
  const loading = !activeScan;
  const truncated = activeSuccess?.result.truncated;
  const scanError =
    activeScan && "error" in activeScan
      ? activeScan.error instanceof ApplicationError
        ? activeScan.error.message
        : msg("The radar could not refresh. Retry before relying on these results.")
      : "";
  const currentDraft = useRef(emptyRadarPreferences),
    savedPreferences = useRef(emptyRadarPreferences),
    savedSearches = useRef<RadarSavedSearch[]>([]),
    owner = useRef<string | null>(null),
    alive = useRef(true),
    privateEpoch = useRef(0);
  const savedSearchAnchor = useRef<HTMLDivElement>(null);
  const shortlist = useRef<HTMLElement>(null);
  const openedSavedSearchAnchor = useRef(false);
  useEffect(() => {
    if (
      openedSavedSearchAnchor.current ||
      !state?.savedSearches?.length ||
      location.hash !== "#saved-radar-searches"
    )
      return;
    const frame = requestAnimationFrame(() => {
      if (savedSearchAnchor.current && location.hash === "#saved-radar-searches") {
        openedSavedSearchAnchor.current = true;
        savedSearchAnchor.current.scrollIntoView({ block: "start" });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [state?.savedSearches]);
  function replaceDraft(value: RadarPreferences) {
    currentDraft.current = value;
    setDraft(value);
  }
  const hasUnsaved = () => {
    const key = preferenceKey(currentDraft.current);
    return (
      key !== preferenceKey(savedPreferences.current) &&
      !savedSearches.current.some((search) => key === preferenceKey(search.preferences))
    );
  };
  function edit(value: Partial<RadarPreferences>) {
    replaceDraft({ ...currentDraft.current, ...value });
  }
  function editSkill(skill: string, priority: string) {
    edit({
      requiredSkill: priority === "mandatory" && skill ? skill : undefined,
      preferredSkill: priority === "preferred" && skill ? skill : undefined,
    });
  }
  function preview(next: RadarPreferences) {
    setApplied(next);
    setLimit(10);
    setError("");
  }
  function previewWithSkill(preferredSkill?: string) {
    if (
      preferenceKey(currentDraft.current) !== preferenceKey(applied) &&
      !window.confirm(t("Replace the search fields in your radar draft?"))
    )
      return;
    const next = { ...applied, requiredSkill: undefined, preferredSkill };
    replaceDraft(next);
    preview(next);
    setNotice("");
    shortlist.current?.focus({ preventScroll: true });
  }
  useNavigationCheck(
    () =>
      !hasUnsaved() || window.confirm(t("Your radar preferences are unsaved. Leave this page?")),
  );
  function failed(e: unknown) {
    if (!alive.current) return;
    if (e instanceof ApplicationError && (e.status === 401 || e.status === 403)) {
      privateEpoch.current++;
      if (owner.current) {
        savedPreferences.current = emptyRadarPreferences;
        savedSearches.current = [];
        replaceDraft(emptyRadarPreferences);
        setApplied(emptyRadarPreferences);
        setSaved(new Set());
      }
      owner.current = null;
      setState(null);
    } else
      setError(
        e instanceof ApplicationError
          ? e.message
          : msg("The radar could not refresh. Retry before relying on these results."),
      );
  }
  useEffect(() => {
    alive.current = true;
    const leave = (event: BeforeUnloadEvent) => {
      if (hasUnsaved()) event.preventDefault();
    };
    window.addEventListener("beforeunload", leave);
    return () => {
      alive.current = false;
      window.removeEventListener("beforeunload", leave);
    };
  }, []);
  useEffect(() => {
    let cancelled = false;
    const epoch = ++privateEpoch.current;
    void radar
      .read()
      .then((value) => {
        if (cancelled || epoch !== privateEpoch.current) return;
        const switched = owner.current !== null && owner.current !== value.ownerId;
        owner.current = value.ownerId;
        setAccessResolved(true);
        setState(value);
        const incoming = value.preferences ?? emptyRadarPreferences;
        const replace =
          switched ||
          preferenceKey(currentDraft.current) === preferenceKey(savedPreferences.current);
        savedSearches.current = value.savedSearches ?? [];
        savedPreferences.current = incoming;
        if (replace) {
          replaceDraft(incoming);
          setApplied(incoming);
        }
      })
      .catch((e) => {
        if (!cancelled && epoch === privateEpoch.current) {
          setAccessResolved(true);
          failed(e);
        }
      });
    void bookmarks
      .list({ limit: 50 })
      .then((value) => {
        if (!cancelled && epoch === privateEpoch.current)
          setSaved(new Set(value.data.map((j) => j.jobId)));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [radar, bookmarks, scan]);
  function useCatalogSearch(search: RadarCatalogSearch) {
    if (!accessResolved || busy) return false;
    const next = radarPreferencesSchema.safeParse({
      ...currentDraft.current,
      query: search.q,
      track: search.track ?? "",
      requiredSkill: search.requiredSkill,
      preferredSkill: search.preferredSkill,
      workplaces: search.workplace ? [search.workplace] : [],
      location: search.location ?? "",
      levels: search.level ? [search.level] : [],
      recentValidation: search.freshness === "recent-validation" ? true : undefined,
      employerConfirmed: search.freshness === "employer-confirmed" ? true : undefined,
      salaryDisclosed: search.salaryDisclosure === "stated" ? true : undefined,
      workAuthorizationStated: search.workAuthorizationDisclosure === "stated" ? true : undefined,
    });
    if (!next.success) {
      setError(msg("Check the radar fields and try again."));
      return false;
    }
    if (hasUnsaved() && !window.confirm(t("Replace the search fields in your radar draft?")))
      return false;
    replaceDraft(next.data);
    setApplied(next.data);
    setLimit(10);
    setError("");
    setNotice("");
    return true;
  }
  async function change(action: "save" | "clear" | "review" | NamedSearchAction) {
    const operation = typeof action === "string" ? action : action.operation;
    if (!state || busy) return;
    const expectedOwnerId = state.ownerId;
    if (owner.current !== expectedOwnerId) return;
    if (
      operation === "clear" &&
      hasUnsaved() &&
      !window.confirm(t("Clear saved preferences and discard your radar draft?"))
    )
      return;
    const submitted = currentDraft.current;
    const epoch = ++privateEpoch.current;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const expectedRevision = state.revision;
      const input =
        typeof action === "string"
          ? action === "save"
            ? {
                operation: action,
                expectedRevision,
                preferences: radarPreferencesSchema.parse(submitted),
              }
            : { operation: action, expectedRevision }
          : action.operation === "save-search"
            ? { ...action, expectedRevision, preferences: radarPreferencesSchema.parse(submitted) }
            : { ...action, expectedRevision };
      const value = await radar.change(input, expectedOwnerId);
      if (!alive.current || epoch !== privateEpoch.current) return;
      if (value.ownerId !== expectedOwnerId)
        throw new ApplicationError(
          "RF_UNAUTHORIZED",
          401,
          "Your account changed. Refresh the private tracker.",
        );
      owner.current = value.ownerId;
      setState(value);
      savedSearches.current = value.savedSearches ?? [];
      if (operation === "save" || operation === "clear") {
        const confirmed = value.preferences ?? emptyRadarPreferences;
        savedPreferences.current = confirmed;
        if (preferenceKey(currentDraft.current) === preferenceKey(submitted))
          replaceDraft(confirmed);
        setApplied(confirmed);
      }
      setNotice(
        operation === "clear"
          ? msg("Saved radar preferences cleared.")
          : operation === "review"
            ? msg("Review time recorded. No application was sent.")
            : operation === "save-search"
              ? msg("Radar search saved.")
              : operation === "delete-search"
                ? msg("Saved radar search deleted.")
                : msg("Radar preferences saved privately."),
      );
      return value;
    } catch (e) {
      if (epoch === privateEpoch.current) failed(e);
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  async function save(job: PublishedJob) {
    setBusy(true);
    setError("");
    try {
      const removing = saved.has(job.id);
      await (removing ? bookmarks.remove(job.id) : bookmarks.save(job.id));
      if (alive.current)
        setSaved((current) => {
          const next = new Set(current);
          removing ? next.delete(job.id) : next.add(job.id);
          return next;
        });
    } catch (e) {
      failed(e);
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  const savedMatchCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const search of state?.savedSearches ?? []) {
      const snapshot = scans?.get(radarScanKey(search.preferences));
      if (!snapshot || !("result" in snapshot)) continue;
      counts.set(
        search.id,
        countRadarMatches(
          snapshot.result.jobs,
          search.preferences,
          Date.parse(snapshot.checkedAt),
          true,
        ),
      );
    }
    return counts;
  }, [scans, state?.savedSearches]);
  const results = activeSuccess
    ? shortlistJobs(activeSuccess.result.jobs, applied, Date.parse(activeSuccess.checkedAt), true)
    : [];
  const activeSkill = applied.requiredSkill ?? applied.preferredSkill;
  const reviewingActive =
    !!state?.preferences && preferenceKey(applied) === preferenceKey(state.preferences);
  const lastReviewedAt = reviewingActive ? state?.lastReviewedAt : null;
  const newCount = lastReviewedAt
    ? results.filter(({ job }) => Date.parse(job.publishedAt) > Date.parse(lastReviewedAt)).length
    : null;
  return (
    <div className="preparation-workspace radar-workspace">
      <PageHeading
        eyebrow={t("YOUR SEARCH, WITH REASONS")}
        title={t("Personal job radar")}
        description={t(
          "Choose your constraints. Review a short list with explicit matches and unanswered questions.",
        )}
      />
      <div className="radar-summary panel">
        <Radar size={32} aria-hidden="true" />
        <div>
          {activeSuccess && (
            <strong>
              {t("{count} roles match the current filters", { count: results.length })}
            </strong>
          )}
          <p>
            {t(
              "Ordered by fewer unknown filter fields, then newest publication. This is not a hiring probability.",
            )}
          </p>
          {checkedAt && <small>{t("Catalog loaded {date}", { date: fmt.date(checkedAt) })}</small>}
        </div>
      </div>
      {(error || scanError) && (
        <p className="notice" role="alert">
          {t(error || scanError)}
        </p>
      )}
      {notice && (
        <p className="notice" role="status">
          {t(notice)}
        </p>
      )}
      {!state && (
        <p className="notice">
          {t("Try the radar without an account. Sign in to keep your preferences and save roles.")}{" "}
          <Suspense fallback={<Link href="/account/">{t("Account & privacy")}</Link>}>
            <RadarGuestSignIn />
          </Suspense>
        </p>
      )}
      <div id="saved-radar-searches" ref={savedSearchAnchor}>
        {state?.savedSearches && (
          <RadarSavedSearches
            key={state.ownerId}
            searches={state.savedSearches}
            matchCounts={savedMatchCounts}
            busy={busy}
            onOpen={(search) => {
              if (
                hasUnsaved() &&
                !window.confirm(t("Replace your radar draft with this saved search?"))
              )
                return;
              replaceDraft(search.preferences);
              setApplied(search.preferences);
              setLimit(10);
              setError("");
              setNotice("");
            }}
            onSave={async (name, searchId) => {
              const updated = await change({ operation: "save-search", name, searchId });
              return updated?.savedSearches?.find((item) =>
                searchId ? item.id === searchId : item.name === name,
              )?.id;
            }}
            onDelete={(searchId) => void change({ operation: "delete-search", searchId })}
          />
        )}
      </div>
      <Suspense fallback={null}>
        <RadarSearchOffer disabled={!accessResolved || busy} onApply={useCatalogSearch} />
      </Suspense>
      <form
        className="panel section-block"
        onSubmit={(e) => {
          e.preventDefault();
          const parsed = radarPreferencesSchema.safeParse(draft);
          if (!parsed.success) {
            setError(msg("Check the radar fields and try again."));
            return;
          }
          preview(parsed.data);
        }}
      >
        <h2>{t("Your search preferences")}</h2>
        <div className="catalog-filter-grid">
          <label>
            {t("Search jobs")}
            <input
              aria-label={t("Search jobs")}
              value={draft.query}
              maxLength={200}
              onChange={(e) => edit({ query: e.target.value })}
            />
          </label>
          <label>
            {t("Career track")}
            <select
              aria-label={t("Career track")}
              value={draft.track}
              onChange={(e) => edit({ track: e.target.value as RadarPreferences["track"] })}
            >
              <option value="">{t("All tracks")}</option>
              {tracks.map((v) => (
                <option key={v} value={v}>
                  {t(v)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Preferred location phrase")}
            <input
              aria-label={t("Preferred location phrase")}
              placeholder={t("e.g. Singapore, 新加坡, シンガポール")}
              maxLength={200}
              value={draft.location}
              onChange={(e) => edit({ location: e.target.value })}
            />
          </label>
          <label>
            {t("Skill to match")}
            <select
              aria-label={t("Skill to match")}
              value={draftSkill}
              onChange={(event) => editSkill(event.target.value, draftSkillPriority)}
            >
              <option value="">{t("All skills")}</option>
              {draftSkill && !skillOptions.some((skill) => skill.id === draftSkill) && (
                <option value={draftSkill}>{t(skillLabel(draftSkill))}</option>
              )}
              {skillOptions.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Skill priority")}
            <select
              aria-label={t("Skill priority")}
              disabled={!draftSkill}
              value={draftSkillPriority}
              onChange={(event) => editSkill(draftSkill, event.target.value)}
            >
              <option value="mandatory">{t("Required skill")}</option>
              <option value="preferred">{t("Preferred skill")}</option>
            </select>
          </label>
          <label>
            {t("My relevant years of experience")}
            <input
              aria-label={t("My relevant years of experience")}
              type="number"
              min={0}
              max={80}
              step="0.5"
              value={draft.experienceYears ?? ""}
              onChange={(e) =>
                edit({ experienceYears: e.target.value === "" ? null : Number(e.target.value) })
              }
            />
          </label>
          <label>
            {t("Minimum advertised salary")}
            <input
              aria-label={t("Minimum advertised salary")}
              type="number"
              min={0.01}
              max={1e9}
              step="any"
              value={draft.minimumSalary ?? ""}
              onChange={(e) =>
                edit({ minimumSalary: e.target.value === "" ? null : Number(e.target.value) })
              }
            />
          </label>
          <label>
            {t("Salary currency")}
            <input
              aria-label={t("Salary currency")}
              maxLength={3}
              pattern="[A-Z]{3}"
              value={draft.currency}
              onChange={(e) => edit({ currency: e.target.value.toUpperCase() })}
            />
          </label>
          <label>
            {t("Salary period")}
            <select
              aria-label={t("Salary period")}
              value={draft.interval}
              onChange={(e) => edit({ interval: e.target.value as RadarPreferences["interval"] })}
            >
              {(["hour", "month", "year"] as const).map((v) => (
                <option value={v} key={v}>
                  {t(v)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <fieldset>
          <legend>{t("Workplace")}</legend>
          <div className="radar-options">
            {workplaces.map((v) => (
              <label className="preparation-check" key={v}>
                <input
                  type="checkbox"
                  checked={draft.workplaces.includes(v)}
                  onChange={(e) =>
                    edit({
                      workplaces: e.target.checked
                        ? [...draft.workplaces, v]
                        : draft.workplaces.filter((x) => x !== v),
                    })
                  }
                />
                {t(v)}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>{t("Level")}</legend>
          <div className="radar-options">
            {jobLevels.map((v) => (
              <label className="preparation-check" key={v}>
                <input
                  type="checkbox"
                  checked={draft.levels.includes(v)}
                  onChange={(e) =>
                    edit({
                      levels: e.target.checked
                        ? [...draft.levels, v]
                        : draft.levels.filter((x) => x !== v),
                    })
                  }
                />
                {t(levelLabels[v])}
              </label>
            ))}
          </div>
        </fieldset>
        {(
          [
            ["recentValidation", fieldLabels.source],
            ["employerConfirmed", fieldLabels.employer],
          ] as const
        ).map(([field, label]) => (
          <label className="preparation-check" key={field}>
            <input
              type="checkbox"
              checked={
                !!draft[field] && (field === "employerConfirmed" || !draft.employerConfirmed)
              }
              onChange={(event) =>
                edit({
                  recentValidation:
                    field === "recentValidation" && event.target.checked ? true : undefined,
                  employerConfirmed:
                    field === "employerConfirmed" && event.target.checked ? true : undefined,
                })
              }
            />
            {t(label)}
          </label>
        ))}
        {(
          [
            ["salaryDisclosed", fieldLabels["salary-disclosure"]],
            ["workAuthorizationStated", fieldLabels["work-authorization"]],
          ] as const
        ).map(([field, label]) => (
          <label className="preparation-check" key={field}>
            <input
              type="checkbox"
              checked={!!draft[field]}
              onChange={(e) => edit({ [field]: e.target.checked ? true : undefined })}
            />
            {t(label)}
          </label>
        ))}
        <label className="preparation-check">
          <input
            type="checkbox"
            checked={draft.includeUnknown}
            onChange={(e) => edit({ includeUnknown: e.target.checked })}
          />
          {t("Keep roles with unknown filter information")}
        </label>
        <p className="muted">
          {t(
            "Common English, Chinese and Japanese place names are recognized. Original locations stay visible; city and country are not inferred. Remote does not establish work authorization. Years are self-reported; level and language requirements still need review.",
          )}
        </p>
        <p className="muted">
          {t(
            "Salary compares the advertised lower bound in the same currency and period. Overlapping ranges, missing lower bounds and other currencies remain unknown; no exchange rates or annualization are assumed.",
          )}
        </p>
        <div className="button-row">
          <button className="button primary" type="submit">
            {t("Find my shortlist")}
          </button>
          <button
            className="button secondary"
            type="button"
            disabled={!state || busy}
            onClick={() => void change("save")}
          >
            {t("Save radar preferences")}
          </button>
          <button
            className="button secondary"
            type="button"
            disabled={!state?.preferences || busy}
            onClick={() => void change("clear")}
          >
            {t("Clear saved preferences")}
          </button>
          <button
            className="button secondary"
            type="button"
            disabled={busy || loading}
            onClick={() => {
              setError("");
              setScan((v) => v + 1);
            }}
          >
            {t("Refresh radar")}
          </button>
        </div>
      </form>
      <section
        className="section-block"
        aria-label={t("Radar shortlist")}
        ref={shortlist}
        tabIndex={-1}
      >
        <h2>{t("Radar shortlist")}</h2>
        {loading ? (
          <p role="status">{t("Checking published roles…")}</p>
        ) : activeSuccess ? (
          <p role="status">
            {t("{count} roles match the current filters", { count: results.length })}
          </p>
        ) : null}
        {truncated && (
          <p className="notice">
            {t(
              "This scan reached the 500-role limit. Browse the catalog for more; this shortlist is not exhaustive.",
            )}
          </p>
        )}
        {newCount !== null && (
          <p>{t("{count} matching roles published since your last review", { count: newCount })}</p>
        )}
        <div className="button-row">
          <button
            className="button secondary"
            disabled={loading || !checkedAt || !reviewingActive || busy}
            onClick={() => void change("review")}
          >
            {t("Mark radar reviewed")}
          </button>
          <Link className="button secondary" href="/jobs/">
            {t("Browse roles")}
            <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
        {!loading && checkedAt && !results.length && (
          <div className="panel">
            <h3>{t("No shortlist yet")}</h3>
            <p>
              {t(
                "Broaden a filter or include unknown information. A missing result does not mean there are no opportunities.",
              )}
            </p>
            {activeSkill && !truncated && (
              <div className="button-row">
                {applied.requiredSkill && (
                  <button
                    type="button"
                    className="button secondary"
                    disabled={busy}
                    onClick={() => previewWithSkill(applied.requiredSkill)}
                  >
                    {t("Search roles with this preferred skill")}
                  </button>
                )}
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={() => previewWithSkill()}
                >
                  {t("Preview without a skill filter")}
                </button>
              </div>
            )}
            {process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && (
              <Link className="button secondary" href={externalTrackerHref} prefetch={false}>
                {t("Track a role from elsewhere")}
              </Link>
            )}
          </div>
        )}
        <div className="catalog-results">
          {results.slice(0, limit).map(({ job, checks }) => (
            <div key={job.id} className="radar-result">
              <JobCard
                job={job}
                saved={saved.has(job.id)}
                busy={busy}
                onOpen={() => setSelected(job)}
                onSave={() => save(job)}
              />
              <div className="radar-reasons">
                <strong>{t("Why this role is here")}</strong>
                {!checks.length && (
                  <p>{t("No personal constraints applied; showing recent published roles.")}</p>
                )}
                <ul>
                  {checks.map((c) => (
                    <li key={c.field}>
                      {t(fieldLabels[c.field])}:{" "}
                      {c.status === "match" ? t("Matches your filter") : t("Needs confirmation")}
                    </li>
                  ))}
                </ul>
                {!job.conditions.workAuthorization?.trim() && (
                  <p>
                    {t("Work authorization")} · {t("Unknown / not supplied")}
                  </p>
                )}
                <div className="button-row">
                  <Link className="text-link" href={`/matches/?job=${job.id}`}>
                    {t("Compare with my evidence")}
                  </Link>
                  {activeSkill && (
                    <RadarSkillPractice
                      job={job}
                      skill={activeSkill}
                      priority={applied.requiredSkill ? "mandatory" : "preferred"}
                    />
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
        {results.length > limit && (
          <button className="button secondary" onClick={() => setLimit((v) => v + 10)}>
            {t("Show ten more roles")}
          </button>
        )}
      </section>
      {selected && <JobDetails job={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
