"use client";
import Link, { useLinkStatus } from "next/link";
import { useCatalogReview } from "./catalog-review";
import { CatalogReturnTarget } from "./catalog-return-target";
import { CatalogListingReview } from "./catalog-listing-review";
import { CatalogJump } from "./catalog-jump";
import { RoleSearchTitles } from "./role-search-titles";
import { SearchSkills } from "./search-skills";
import { SearchFeed } from "./search-feed";
import {
  Search,
  SlidersHorizontal,
  Compass,
  ChevronDown,
  MapPin,
  ListCollapse,
} from "lucide-react";
import "./catalog-discovery.css";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { PageHeading } from "../ui/page-heading";
import { CareerPathBrowser } from "../career-path-browser";
import { careerPaths, careerPathIds, type CareerPathId } from "@/modules/jobs/specializations";
import { tracks } from "@/modules/skills/catalog";
import { localizedSkillName, type SkillEntry } from "@/modules/skills/model";
import type { SkillClient } from "@/modules/skills/ports";
import {
  jobLevels,
  workplaces,
  querySchema,
  type JobQuery,
  type CatalogPage,
  type PublishedJob,
} from "@/modules/jobs/model";
import type { CatalogClient, BookmarkClient } from "@/modules/jobs/ports";
import { ApplicationError } from "@/modules/platform/errors";
import { externalTrackerFromCatalog } from "@/modules/applications/external-entry";
import { msg, useI18n } from "@/lib/i18n";
import "./role-comparison.css";
import { jobSearchQuery, jobSearchHref, radarSearchHref } from "@/modules/jobs/search-link";
import { comparisonHref, comparisonStudyHref, maxComparedRoles } from "@/modules/jobs/comparison";
import { JobCard, levelLabels } from "./job-card";
import { JobDetails } from "./job-details";
import { earlyGuideHref } from "@/modules/jobs/early-career";
import { earlyCopy } from "@/modules/jobs/early-copy";
import { remoteGuideHref } from "@/modules/jobs/remote-guide";
import { payCopy } from "@/modules/jobs/pay-copy";
import { remoteCopy } from "@/modules/jobs/remote-copy";
import { cityGuideHref, cityNames, jobCities } from "@/modules/jobs/city-guide";
import { cityCopy } from "@/modules/jobs/city-copy";
import { knownLocationMatches } from "@/modules/jobs/location";
import { LocationShortcuts } from "./location-shortcuts";
import { SearchPathPractice } from "./search-path-practice";
import { SearchRecovery } from "./search-recovery";
import { RegionalJobBoards } from "./regional-job-boards";
import { BookmarksPanel } from "./bookmarks-panel";
import { BrowserRoleList } from "./browser-role-list";
import { BrowserSaveOffer } from "./browser-save-offer";
import { browserListEntry, browserRolesAnchor, useBrowserRoles } from "./browser-roles";
import {
  clearComparedRoles,
  removeComparedRole,
  toggleComparedRole,
  useComparedRoles,
} from "./comparison-selection";
const compactPreference = "rolefoundry:jobs-compact:v1";

function catalogFilters(query?: JobQuery) {
  return {
    q: query?.q ?? "",
    track: query?.track ?? "",
    requiredSkill: query?.requiredSkill ?? "",
    preferredSkill: query?.preferredSkill ?? "",
    workplace: query?.workplace ?? "",
    location: query?.location ?? "",
    level: query?.level ?? "",
    sort: query?.sort ?? "",
    freshness: query?.freshness ?? "",
    salaryDisclosure: query?.salaryDisclosure ?? "",
    workAuthorizationDisclosure: query?.workAuthorizationDisclosure ?? "",
  };
}
// The server form is usable before the client bundle loads. Capture edits
// before the first client-rendered update can replace its input values.
function readCatalogForm(form: HTMLFormElement) {
  const fields = new FormData(form);
  const values = catalogFilters();
  for (const key of Object.keys(values) as (keyof typeof values)[]) {
    const value = fields.get(key);
    if (typeof value === "string") values[key] = value;
  }
  if (fields.getAll("freshness").includes("employer-confirmed"))
    values.freshness = "employer-confirmed";
  return values;
}

function advancedCount(filters: ReturnType<typeof catalogFilters>) {
  return Object.entries(filters).filter(
    ([key, value]) => key !== "q" && key !== "location" && value,
  ).length;
}
function CompanyLinkLabel() {
  const { pending } = useLinkStatus();
  const { t } = useI18n();
  return <span aria-live="polite">{pending ? t("Loading companies…") : t("Browse by company")}</span>;
}

export function CatalogScreen({
  catalog,
  bookmarks,
  skills,
  initialPage,
  initialError,
  initialQuery,
  initialNotice,
}: {
  catalog: CatalogClient;
  bookmarks: BookmarkClient;
  skills: SkillClient;
  initialPage?: CatalogPage;
  initialError?: string;
  initialQuery?: JobQuery;
  initialNotice?: string;
}) {
  const { t, locale, setLocale } = useI18n();
  const [skillOptions, setSkillOptions] = useState<SkillEntry[]>([]);
  useEffect(() => {
    let active = true;
    void skills
      .get()
      .then((dictionary) => {
        if (active) setSkillOptions(dictionary.skills.filter((skill) => skill.status === "active"));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [skills]);
  const { roles: compared, persistent: retainsComparison } = useComparedRoles();
  const comparisonIds = compared.map((job) => job.id);
  const [filters, setFilters] = useState(() => catalogFilters(initialQuery));
  const [advanced, setAdvanced] = useState(() => advancedCount(catalogFilters(initialQuery)) > 0);
  const searchForm = useRef<HTMLFormElement>(null);
  useLayoutEffect(() => {
    const form = searchForm.current;
    if (!form) return;
    const values = readCatalogForm(form);
    setFilters(values);
    const extra = form.querySelector("details");
    if (extra) setAdvanced(extra.open);
  }, []);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    try {
      setCompact(localStorage.getItem(compactPreference) === "1");
    } catch {
      // The view can still be changed when storage is blocked.
    }
  }, []);
  function toggleCompact() {
    setCompact(!compact);
    try {
      if (compact) localStorage.removeItem(compactPreference);
      else localStorage.setItem(compactPreference, "1");
    } catch {
      // Keep the choice for this visit.
    }
  }
  const [guides, setGuides] = useState(false);
  const [query, setQuery] = useState<JobQuery>(initialQuery ?? querySchema.parse({})),
    [page, setPage] = useState<CatalogPage | null>(initialPage || null),
    [pageFor, setPageFor] = useState(() => jobSearchHref(query)),
    [selected, setSelected] = useState<PublishedJob | null>(null);
  const [missing, setMissing] = useState<ReadonlySet<string>>(new Set());
  // Keep observed misses across refinements of this search. A later positive
  // check or a new publication version makes the role eligible again.
  const listingCheck = useCallback((version: string, listed: boolean) => {
    setMissing((previous) => {
      if (previous.has(version) === !listed) return previous;
      const next = new Set(previous);
      if (listed) next.delete(version);
      else next.add(version);
      return next;
    });
  }, []);
  // Use one browser timestamp for each set of results, after server hydration.
  const [asOf, setAsOf] = useState<number | null>(null);
  useEffect(() => {
    setAsOf(Date.now());
  }, [page]);
  const skillFilter = query.preferredSkill ? "preferredSkill" : "requiredSkill";
  const skillFilterLabel =
    skillFilter === "preferredSkill" ? t("Preferred skill") : t("Required skill");
  const selectedSkill = filters[skillFilter];
  const [loading, setLoading] = useState(!initialPage && !initialError),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(initialNotice ?? ""),
    [login, setLogin] = useState(false),
    [tab, setTab] = useState<"catalog" | "saved">("catalog");
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const localRoles = useBrowserRoles();
  // A role can be server-rendered before we know where a save should go.
  const [guest, setGuest] = useState<boolean | null>(null);
  const savedRequest = useRef(0);
  const [saveOffer, setSaveOffer] = useState<string | null>(null);
  function showBrowserList() {
    setTab("saved");
    requestAnimationFrame(() => {
      const target = document.getElementById(browserRolesAnchor);
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "start" });
    });
  }
  function failed(error: unknown) {
    setError(
      error instanceof ApplicationError
        ? error.message
        : msg("Unable to load the catalog. Try again."),
    );
    setLogin(error instanceof ApplicationError && error.status === 401);
  }
  function refreshSaved() {
    const request = ++savedRequest.current;
    setGuest(null);
    void bookmarks
      .list({ limit: 50 })
      .then((value) => {
        if (request !== savedRequest.current) return;
        setGuest(false);
        setSaved(new Set(value.data.map((item) => item.jobId)));
      })
      .catch((error) => {
        if (request !== savedRequest.current) return;
        setGuest(error instanceof ApplicationError && error.status === 401);
        setSaved(new Set());
      });
  }
  useEffect(() => {
    refreshSaved();
    return () => {
      savedRequest.current++;
    };
  }, [bookmarks]);
  const firstQuery = useRef(true);
  const moreRequest = useRef<AbortController | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const skipInitialRequest = firstQuery.current && initialPage;
    firstQuery.current = false;
    if (!skipInitialRequest) {
      setLoadingMore(false);
      setLoading(true);
      setError("");
      void catalog
        .list(query, controller.signal)
        .then((value) => {
          if (!controller.signal.aborted) {
            setPage(value);
            setPageFor(jobSearchHref(query));
          }
        })
        .catch((error) => {
          if (!controller.signal.aborted) {
            setPage(null);
            failed(error);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }
    return () => {
      controller.abort();
      moreRequest.current?.abort();
      moreRequest.current = null;
    };
  }, [catalog, query]);
  function loadMore() {
    if (!page?.nextCursor || moreRequest.current) return;
    const controller = new AbortController();
    moreRequest.current = controller;
    setLoadingMore(true);
    void catalog
      .list({ ...query, cursor: page.nextCursor }, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setPage({ ...next, data: [...page.data, ...next.data] });
      })
      .catch((error) => {
        if (!controller.signal.aborted) failed(error);
      })
      .finally(() => {
        if (moreRequest.current === controller) {
          moreRequest.current = null;
          setLoadingMore(false);
        }
      });
  }
  function commitQuery(next: JobQuery) {
    setQuery(next);
    setNotice("");
    const href = jobSearchHref(next);
    if (window.location.pathname + window.location.search + window.location.hash !== href)
      window.history.pushState(null, "", href);
  }
  useEffect(() => {
    const restoreList = () => {
      const entry = browserListEntry(window.location.hash);
      if (!entry) return false;
      if (entry.locale) setLocale(entry.locale, { remember: false });
      showBrowserList();
      return true;
    };
    const restore = () => {
      if (!/\/jobs\/?$/.test(window.location.pathname)) return;
      const next = jobSearchQuery(new URLSearchParams(window.location.search));
      const value = next ?? querySchema.parse({});
      setFilters(catalogFilters(value));
      setAdvanced(advancedCount(catalogFilters(value)) > 0);
      setGuides(false);
      setQuery(value);
      setSelected(null);
      if (!restoreList()) setTab("catalog");
      setNotice(next ? "" : msg("This search link is invalid. Showing all published roles."));
    };
    restoreList();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [setLocale]);
  function apply(
    specialization: CareerPathId | "all" = query.specialization || "all",
    nextFilters = filters,
  ) {
    const input = {
      ...Object.fromEntries(Object.entries(nextFilters).filter(([, value]) => value !== "")),
      ...(specialization === "all" ? {} : { specialization }),
    };
    const value = querySchema.safeParse(input);
    if (value.success) commitQuery(value.data);
    else setError(msg("Check the search fields and try again."));
  }
  async function open(id: string) {
    setError("");
    try {
      setSelected(await catalog.find(id));
    } catch (error) {
      failed(error);
    }
  }
  async function save(job: PublishedJob) {
    if (guest === null) return;
    const eligible = job.sources.length > 0 && job.sources.every((source) => !source.isDemo);
    if (guest && eligible) {
      setSaveOffer((current) => (current === job.id ? null : job.id));
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const already = saved.has(job.id);
      await (already ? bookmarks.remove(job.id) : bookmarks.save(job.id));
      setSaved((current) => {
        const next = new Set(current);
        if (already) next.delete(job.id);
        else next.add(job.id);
        return next;
      });
      setNotice(
        already
          ? msg("Saved role removed.")
          : msg("Role saved privately to your account. No application was sent."),
      );
    } catch (error) {
      if (eligible && error instanceof ApplicationError && error.status === 401) {
        setGuest(true);
        setSaveOffer(job.id);
      } else failed(error);
    } finally {
      setBusy(false);
    }
  }
  const counts = Object.fromEntries(
    careerPathIds.map((id) => [id, page?.counts[id] || 0]),
  ) as Record<CareerPathId, number>;
  const selectedPath = careerPaths.find((path) => path.id === query.specialization);
  const radarHref = radarSearchHref(query);
  const currentSearchHref = jobSearchHref(query);
  const review = useCatalogReview(page?.data ?? []);
  const emptySearch = !loading && page?.data.length === 0 && pageFor === currentSearchHref;

  return (
    <div className="catalog-discovery">
      <PageHeading
        eyebrow={t("PUBLISHED ROLES · TRACEABLE SOURCES")}
        title={t("Find AI jobs")}
        description={t("Compare requirements and check the original listing before you apply.")}
        action={
          <div className="catalog-tabs">
            <button
              className={`button ${tab === "catalog" ? "primary" : "secondary"}`}
              aria-pressed={tab === "catalog"}
              onClick={() => {
                if (browserListEntry(window.location.hash))
                  window.history.replaceState(
                    null,
                    "",
                    window.location.pathname + window.location.search,
                  );
                setTab("catalog");
              }}
            >
              {t("Browse roles")}
            </button>
            <a
              href={`#${browserRolesAnchor}`}
              role="button"
              className={`button ${tab === "saved" ? "primary" : "secondary"}`}
              aria-pressed={tab === "saved"}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                setTab("saved");
              }}
              onKeyDown={(event) => {
                if (event.key !== " ") return;
                event.preventDefault();
                setTab("saved");
              }}
            >
              {t("My saved roles")}
            </a>
            <Link
              className="button secondary"
              href={currentSearchHref.replace(/^\/jobs\//, "/jobs/companies/")}
              prefetch={false}
            >
              <CompanyLinkLabel />
            </Link>
            <Link className="button secondary" href="/radar/" prefetch={false}>
              {t("Personal job radar")}
            </Link>
          </div>
        }
      />
      {error && (
        <div className="notice section-block" role="alert">
          <p>{t(error)}</p>
          {login && (
            <Link className="button secondary" href="/account/">
              {t("Sign in to save roles")}
            </Link>
          )}
          <button
            className="button secondary"
            disabled={busy}
            onClick={() => setQuery({ ...query, cursor: undefined })}
          >
            {t("Reload catalog")}
          </button>
        </div>
      )}
      {notice && (
        <p className="notice" role="status">
          {t(notice)}
        </p>
      )}
      {compared.length > 0 && (
        <section className="panel catalog-comparison" aria-label={t("Role comparison selection")}>
          <h2>{t("Choose two or three published roles")}</h2>
          <p role="status">{t("{n} of 3 roles selected", { n: compared.length })}</p>
          {retainsComparison && (
            <p className="muted">{t("Your comparison is saved in this browser.")}</p>
          )}
          <div className="tags">
            {compared.map((job) => (
              <button
                className="button secondary"
                key={job.id}
                aria-label={t("Remove {title} from comparison", { title: job.title })}
                onClick={() => toggleComparedRole(job.id, job.title)}
              >
                {job.title} ×
              </button>
            ))}
          </div>
          <button className="button secondary" type="button" onClick={clearComparedRoles}>
            {t("Clear comparison")}
          </button>
          {compared.length >= 2 && (
            <div className="button-row">
              <Link
                prefetch={false}
                className="button primary"
                href={comparisonHref(comparisonIds)}
              >
                {t("Compare selected roles")}
              </Link>
              {tab === "saved" && (
                <Link
                  prefetch={false}
                  className="button secondary"
                  href={comparisonStudyHref(comparisonIds)}
                >
                  {t("Find courses for selected roles")}
                </Link>
              )}
            </div>
          )}
        </section>
      )}
      {tab === "saved" ? (
        <>
          <BrowserRoleList
            catalog={catalog}
            missing={missing}
            onListingCheck={listingCheck}
            comparisonIds={comparisonIds}
            onCompare={toggleComparedRole}
          />
          <BookmarksPanel
            client={bookmarks}
            onOpen={open}
            onChange={(id) => {
              removeComparedRole(id);
              refreshSaved();
            }}
            comparisonIds={comparisonIds}
            onCompare={toggleComparedRole}
          />
        </>
      ) : (
        <>
          <form
            ref={searchForm}
            className="panel catalog-search section-block"
            method="get"
            action="/jobs/"
            onSubmit={(event) => {
              event.preventDefault();
              const values = readCatalogForm(event.currentTarget);
              setFilters(values);
              apply(undefined, values);
            }}
          >
            {query.specialization && (
              <input type="hidden" name="specialization" value={query.specialization} />
            )}
            <div className="catalog-query">
              <label>
                <Search size={16} aria-hidden="true" />
                {t("Search jobs")}
                <input
                  className="text-input"
                  id="catalog-keyword"
                  aria-label={t("Search jobs")}
                  name="q"
                  maxLength={200}
                  placeholder={t("Title, company, skills or specialization")}
                  value={filters.q}
                  onChange={(event) => setFilters({ ...filters, q: event.target.value })}
                />
              </label>
              <label>
                <MapPin size={16} aria-hidden="true" />
                {t("Location")}
                <input
                  className="text-input"
                  aria-label={t("Location")}
                  name="location"
                  placeholder={t("e.g. Singapore, 新加坡, シンガポール")}
                  maxLength={200}
                  value={filters.location}
                  onChange={(event) => setFilters({ ...filters, location: event.target.value })}
                />
              </label>

              <button className="button primary" type="submit">
                {t("Search published roles")}
              </button>
            </div>
            <div className="catalog-shortcuts">
              <LocationShortcuts
                active={query.location}
                onChoose={(location) => {
                  const nextFilters = { ...filters, location };
                  setFilters(nextFilters);
                  apply(undefined, nextFilters);
                }}
              />
              {(query.level === "Intern" || query.level === "Entry") && (
                <Link className="text-link" prefetch={false} href={earlyGuideHref(locale)}>
                  {earlyCopy(locale).title}
                </Link>
              )}
              {query.workplace === "Remote" && (
                <Link className="text-link" prefetch={false} href={remoteGuideHref(locale)}>
                  {remoteCopy(locale).title}
                </Link>
              )}
              {query.salaryDisclosure === "stated" && (!query.workplace || query.workplace === "Remote") && (
                <Link className="text-link" prefetch={false} href={remoteGuideHref(locale)+"#remote-pay"}>
                  {t("Remote")} · {payCopy(locale).title}
                </Link>
              )}
              {jobCities.map((city) =>
                query.location && knownLocationMatches(cityNames[city].en, query.location) ? (
                  <Link key={city} className="text-link" prefetch={false} href={cityGuideHref(city, locale)}>
                    {cityCopy(city, locale).guides} · {cityNames[city][locale]}
                  </Link>
                ) : null,
              )}
              {(query.specialization ||
                Object.values(filters).some(Boolean) ||
                currentSearchHref !== "/jobs/") && (
                <button
                  className="text-link catalog-reset"
                  type="button"
                  onClick={() => {
                    setFilters(catalogFilters());
                    setGuides(false);
                    commitQuery(querySchema.parse({}));
                  }}
                >
                  {t("Reset filters")}
                </button>
              )}{" "}
            </div>
            <details
              className="catalog-extra"
              open={advanced}
              onToggle={(event) => setAdvanced(event.currentTarget.open)}
            >
              <summary id="catalog-filters">
                <SlidersHorizontal size={16} aria-hidden="true" />
                {t("Filters and sorting")}
                {advancedCount(filters) > 0 && (
                  <span className="catalog-count">{advancedCount(filters)}</span>
                )}
                <ChevronDown size={16} aria-hidden="true" />
              </summary>
              <div className="catalog-filter-grid">
                <label>
                  {t("Career track")}
                  <select
                    className="text-input"
                    aria-label={t("Career track")}
                    name="track"
                    value={filters.track}
                    onChange={(event) => setFilters({ ...filters, track: event.target.value })}
                  >
                    <option value="">{t("All tracks")}</option>
                    {tracks.map((track) => (
                      <option key={track} value={track}>
                        {t(track)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("Workplace")}
                  <select
                    className="text-input"
                    aria-label={t("Workplace")}
                    name="workplace"
                    value={filters.workplace}
                    onChange={(event) => setFilters({ ...filters, workplace: event.target.value })}
                  >
                    <option value="">{t("Any workplace")}</option>
                    {workplaces.map((mode) => (
                      <option key={mode} value={mode}>
                        {t(mode)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {skillFilterLabel}
                  <select
                    className="text-input"
                    aria-label={skillFilterLabel}
                    name={skillFilter}
                    value={selectedSkill}
                    onChange={(event) =>
                      setFilters({ ...filters, [skillFilter]: event.target.value })
                    }
                  >
                    <option value="">
                      {skillFilter === "preferredSkill"
                        ? t("Any preferred skill")
                        : t("Any required skill")}
                    </option>
                    {selectedSkill && !skillOptions.some((skill) => skill.id === selectedSkill) && (
                      <option value={selectedSkill}>{selectedSkill}</option>
                    )}
                    {skillOptions
                      .map((skill) => ({ id: skill.id, label: localizedSkillName(skill, locale) }))
                      .sort((a, b) => a.label.localeCompare(b.label, locale))
                      .map(({ id, label }) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  {t("Level")}
                  <select
                    className="text-input"
                    aria-label={t("Level")}
                    name="level"
                    value={filters.level}
                    onChange={(event) => setFilters({ ...filters, level: event.target.value })}
                  >
                    <option value="">{t("Any level")}</option>
                    {jobLevels.map((level) => (
                      <option key={level} value={level}>
                        {t(levelLabels[level])}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("Sort results")}
                  <select
                    className="text-input"
                    aria-label={t("Sort results")}
                    name="sort"
                    value={filters.sort}
                    onChange={(event) => setFilters({ ...filters, sort: event.target.value })}
                  >
                    <option value="">{t("Catalog order")}</option>
                    <option value="newest">{t("Newest added to RoleFoundry")}</option>
                  </select>
                </label>
              </div>
              <div className="catalog-checks">
                {(
                  [
                    ["recent-validation", msg("Source verified in the past 7 days")],
                    ["employer-confirmed", msg("Employer posting found in the past 7 days")],
                  ] as const
                ).map(([freshness, label]) => (
                  <label className="catalog-compare-toggle" key={freshness}>
                    <input
                      name="freshness"
                      type="checkbox"
                      value={freshness}
                      checked={filters.freshness === freshness}
                      onChange={(event) =>
                        setFilters({ ...filters, freshness: event.target.checked ? freshness : "" })
                      }
                    />
                    {t(label)}
                  </label>
                ))}
                {(
                  [
                    ["salaryDisclosure", msg("Salary disclosed")],
                    ["workAuthorizationDisclosure", msg("Work authorization details stated")],
                  ] as const
                ).map(([field, label]) => (
                  <label className="catalog-compare-toggle" key={field}>
                    <input
                      name={field}
                      type="checkbox"
                      value="stated"
                      checked={filters[field] === "stated"}
                      onChange={(event) =>
                        setFilters({ ...filters, [field]: event.target.checked ? "stated" : "" })
                      }
                    />
                    {t(label)}
                  </label>
                ))}
              </div>
              {query.freshness && page?.appliedFilters.freshness === query.freshness && (
                <p className="muted">
                  {query.freshness === "employer-confirmed"
                    ? t(
                        "The source and employer posting both passed checks in the past 7 days. Check the original listing before applying.",
                      )
                    : t(
                        "Results have at least one real source marked current with a successful check in the past 7 days. Check the original listing before applying.",
                      )}
                </p>
              )}
              {query.workAuthorizationDisclosure && (
                <p className="muted">
                  {t("Review the employer’s work authorization terms before applying.")}
                </p>
              )}
              <p className="muted">
                {t(
                  "Your search link contains public filters, not saved roles or private matching results.",
                )}
              </p>

              <button type="submit" className="button secondary">
                {t("Apply filters")}
              </button>
            </details>
            <noscript>
              <a className="text-link" href="/jobs/">
                {t("Browse roles")}
              </a>
            </noscript>
          </form>
          <div className="catalog-results-tools" id="catalog-results-tools">
            {!loading && page && page.data.length > 0 && (
              <div className="catalog-view-tools">
                <CatalogJump
                  key={pageFor}
                  jobs={review.visible}
                  openFilters={() => setAdvanced(true)}
                />
                <h2 id="catalog-result-count" tabIndex={-1}>
                  {t("Roles shown · {n}", { n: review.visible.length })}
                </h2>
                <button type="button" aria-pressed={compact} onClick={toggleCompact}>
                  <ListCollapse size={16} aria-hidden="true" />
                  {t("Compact list")}
                </button>
                {review.toggle}
              </div>
            )}

            {!loading && page && pageFor === currentSearchHref && (
              <SearchSkills
                key={currentSearchHref}
                jobs={page.data}
                location={query.location}
                missing={missing}
              />
            )}
            <details
              className="catalog-paths"
              open={guides}
              onToggle={(event) => setGuides(event.currentTarget.open)}
            >
              <summary>
                <Compass size={17} aria-hidden="true" />
                {t("Explore AI career paths")}
                {selectedPath && <span className="catalog-count">{t(selectedPath.title)}</span>}
                <ChevronDown size={16} aria-hidden="true" />
              </summary>
              <CareerPathBrowser
                selected={query.specialization || "all"}
                counts={counts}
                countLabel="published"
                onSelect={apply}
              />
            </details>
            {!loading && page && pageFor === currentSearchHref && (
              <SearchFeed key={"feed-" + currentSearchHref} query={query} />
            )}
            {radarHref && (
              <Link className="text-link" prefetch={false} href={radarHref}>
                {t("Preview in job radar")}
              </Link>
            )}
          </div>
          <section className="catalog-list" aria-label={t("Published job results")}>
            {loading && <p role="status">{t("Loading published roles…")}</p>}
            {!loading && page && pageFor === currentSearchHref && (
              <CatalogReturnTarget page={page} busy={busy || loadingMore} loadMore={loadMore} />
            )}
            {emptySearch && (
              <div className="panel">
                <h2>{t("No published roles match these filters")}</h2>
                <p>
                  {t(
                    "Try broader filters. Career guides stay available even when a specialization has no published opening.",
                  )}
                </p>
                {process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && (
                  <Link
                    className="button secondary"
                    href={externalTrackerFromCatalog(query)}
                    prefetch={false}
                  >
                    {t("Track a role from elsewhere")}
                  </Link>
                )}
                <RoleSearchTitles key={currentSearchHref} initial={selectedPath?.id} />
                <SearchRecovery
                  key={`suggestions-${currentSearchHref}`}
                  catalog={catalog}
                  query={query}
                  missing={missing}
                  onApply={(next) => {
                    const confirmed = { ...next, limit: query.limit };
                    setFilters(catalogFilters(confirmed));
                    if (advancedCount(catalogFilters(confirmed))) setAdvanced(true);
                    commitQuery(confirmed);
                  }}
                />
                <RegionalJobBoards location={query.location} />
                {selectedPath && <SearchPathPractice path={selectedPath.id} />}
              </div>
            )}
            {!loading && page && page.data.length > 0 && review.options}
            {!loading && page && pageFor === currentSearchHref && asOf != null && (
              <CatalogListingReview key={`review-${pageFor}`} jobs={review.visible} asOf={asOf} />
            )}
            {!loading && page && page.data.length > 0 && !review.visible.length && (
              <p role="status">
                {review.conditionEmpty
                  ? t(
                      "No visible roles mention this topic. Select all topics or show reviewed roles.",
                    )
                  : t("All loaded roles are reviewed. Turn off the filter to see them again.")}
              </p>
            )}
            <div className="catalog-results">
              {!loading &&
                review.visible.map((job, index) => (
                  <JobCard
                    key={job.versionId}
                    compact={compact}
                    reviewAction={review.action(job, index)}
                    applicationMentions={review.mentions(job)}
                    job={job}
                    search={query}
                    asOf={asOf}
                    onListingCheck={listingCheck}
                    saved={saved.has(job.id)}
                    savedHere={guest === true && localRoles.some((role) => role.id === job.id)}
                    saveOffer={
                      guest && job.sources.every((source) => !source.isDemo) ? (
                        saveOffer === job.id ? (
                          <BrowserSaveOffer job={job} onShow={showBrowserList} />
                        ) : null
                      ) : undefined
                    }
                    busy={busy || guest === null}
                    onOpen={() => void open(job.id)}
                    onSave={() => save(job)}
                    compared={comparisonIds.includes(job.id)}
                    compareDisabled={
                      comparisonIds.length >= maxComparedRoles && !comparisonIds.includes(job.id)
                    }
                    onCompare={() => toggleComparedRole(job.id, job.title)}
                  />
                ))}
            </div>
            {!loading && page?.nextCursor && (
              <button
                className="button secondary"
                disabled={busy || loadingMore}
                onClick={loadMore}
              >
                {t("Load more roles")}
              </button>
            )}
            {!loading && page && page.data.length > 0 && pageFor === currentSearchHref && (
              <RegionalJobBoards key={currentSearchHref} location={query.location} collapsible />
            )}
          </section>
        </>
      )}
      {selected && (
        <JobDetails
          job={selected}
          search={query}
          asOf={asOf}
          onListingCheck={listingCheck}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
