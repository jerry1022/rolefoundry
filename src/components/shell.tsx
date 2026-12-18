"use client";
import { GuardedLink as Link, NavigationGuardProvider } from "./ui/navigation-guard";
import { CatalogChecksProvider } from "./jobs/catalog-checks";
import { CatalogReturnProvider } from "./jobs/catalog-return";
import { navigationSearch } from "@/lib/navigation-search";
import type { practiceShortcuts } from "@/lib/practice-shortcuts";
import "./shell-ai.css";
import { usePathname } from "next/navigation";
import { homeLocalePaths } from "@/lib/home-locales";
import {
  ArrowUpRight,
  BriefcaseBusiness,
  BookOpen,
  Compass,
  CircuitBoard,
  ChevronDown,
  ChevronRight,
  Search,
  FileText,
  Github,
  GraduationCap,
  LayoutDashboard,
  Menu,
  Network,
  PanelsTopLeft,
  Settings2,
  ShieldCheck,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { WorkspaceProvider, useWorkspace } from "@/lib/workspace";
import { LocaleProvider, msg, useI18n } from "@/lib/i18n";
import { LocaleSwitcher } from "./ui/locale-switcher";
import { ThemeSwitcher } from "./ui/theme-switcher";
import { PointerGlow } from "./ui/pointer-glow";

const primaryNavigation = [
  { href: "/workspace/", label: msg("Career command center"), icon: CircuitBoard },
  {
    href: "/jobs/",
    label: msg("Discover roles"),
    icon: Compass,
    links: [{ href: "/radar/", label: msg("Personal job radar"), icon: Target }],
  },
  {
    href: "/applications/",
    label: msg("Applications"),
    icon: BriefcaseBusiness,
    links: [
      { href: "/prepare/", label: msg("Application preparation"), icon: FileText },
      { href: "/outcomes/", label: msg("Application outcomes"), icon: BriefcaseBusiness },
    ],
  },
  {
    href: "/interviews/",
    label: msg("Mock interview"),
    icon: Sparkles,
    links: [
      { href: "/warmup/", label: msg("Interview warm-up"), icon: Sparkles },
      { href: "/feedback/", label: msg("Interview feedback loop"), icon: Sparkles },
      { href: "/review/", label: msg("Review a practice answer"), icon: FileText },
    ],
  },
];
const liveCatalog = process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true";
const learningPlanLink = { href: "/learning/", label: msg("Learning path"), icon: GraduationCap };
const courseResourcesLink = {
  href: "/courses/",
  label: msg("Course resources"),
  sidebarLabel: msg("Learning"),
  icon: BookOpen,
};
const navigationGroups = [
  {
    id: "skills",
    label: msg("Skills & learning"),
    icon: GraduationCap,
    links: [
      { href: "/skills/", label: msg("My skill profile"), icon: Target },
      { href: "/assessments/", label: msg("Skill check"), icon: Sparkles },
      { href: "/matches/", label: msg("Matching & gaps"), icon: Network },
      liveCatalog ? courseResourcesLink : learningPlanLink,
      { href: "/dictionary/", label: msg("Skill dictionary"), icon: Network },
    ],
  },
  {
    id: "portfolio",
    label: msg("Resume & portfolio"),
    icon: FileText,
    links: [
      { href: "/resume/", label: msg("Resume studio"), icon: FileText },
      { href: "/showcase/", label: msg("Portfolio showcase"), icon: PanelsTopLeft },
      { href: "/projects/", label: msg("Portfolio projects"), icon: PanelsTopLeft },
      { href: "/share/", label: msg("Share selected evidence"), icon: PanelsTopLeft },
    ],
  },
];
const homeLink = { href: "/", label: msg("Overview"), icon: LayoutDashboard };
const accountLink = { href: "/account/", label: msg("Account & privacy"), icon: ShieldCheck };
const siteGroup = {
  id: "site",
  label: msg("Site & tools"),
  icon: Settings2,
  links: [
    { href: "/architecture/", label: msg("Architecture"), icon: Network },
    { href: "/admin/", label: msg("Catalog studio"), icon: Settings2 },
  ],
};
const navigation = [
  homeLink,
  ...primaryNavigation.flatMap((item) => [item, ...(item.links ?? [])]),
  ...navigationGroups.flatMap((group) => group.links),
  ...(liveCatalog ? [learningPlanLink] : []),
  accountLink,
  ...siteGroup.links,
];
type NavigationLink = (typeof navigation)[number];
type NavigationGroup = (typeof navigationGroups)[number];

/** Matches the CSS breakpoint where the sidebar becomes an off-canvas panel. */
function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (notify) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", notify);
      return () => media.removeEventListener("change", notify);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

function ShellContent({ children }: { children: ReactNode }) {
  const path = usePathname();
  const connected = process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true";
  const { ready, storageWarning } = useWorkspace();
  // Public GET search is usable before browser-only demo storage initializes.
  const controlsReady =
    ready ||
    (process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" &&
      (/^\/jobs\/?$/.test(path) ||
        Object.values(homeLocalePaths).includes(path.endsWith("/") ? path : path + "/")));
  const [menu, setMenu] = useState(false);
  const [groupChoice, setGroupChoice] = useState<{ path: string; id: string | null }>();
  const [command, setCommand] = useState(false);
  const [shortcutReady, setShortcutReady] = useState(false);
  const [commandQuery, setCommandQuery] = useState("");
  const [exercises, setExercises] = useState<typeof practiceShortcuts | null>(null);
  const commandDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    setCommand(false);
    setMenu(false);
  }, [path]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") {
        setCommand(false);
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommand((value) => !value);
      }
    };
    window.addEventListener("keydown", shortcut);
    setShortcutReady(true);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  useEffect(() => {
    if (command) {
      commandDialog.current?.showModal();
      setCommandQuery("");
    } else commandDialog.current?.close();
  }, [command]);
  const { t } = useI18n();
  useEffect(() => {
    if (!command || !liveCatalog || exercises) return;
    void import("@/lib/practice-shortcuts")
      .then((module) => setExercises(module.practiceShortcuts))
      .catch(() => setExercises([]));
  }, [command, exercises]);
  const matches = navigationSearch(commandQuery);
  const searching = Boolean(commandQuery.trim());
  const pages = searching
    ? navigation.filter((item) => matches(item.href, item.label, t(item.label)))
    : navigation;
  const practices = searching
    ? (exercises?.filter((item) =>
        matches(item.href, item.label, t(item.label), item.keywords + " practice 練習 実践"),
      ) ?? [])
    : [];
  const offCanvas = useMediaQuery("(max-width: 760px)");
  const drawerOpen = menu && offCanvas;
  const menuButton = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLDivElement>(null);
  const restoreMenuFocus = useRef(false);
  const closeMenu = useCallback(() => {
    restoreMenuFocus.current = true;
    setMenu(false);
  }, []);
  useEffect(() => {
    if (!drawerOpen) {
      if (restoreMenuFocus.current && offCanvas) menuButton.current?.focus();
      restoreMenuFocus.current = false;
      return;
    }

    const panel = sidebar.current;
    if (!panel) return;
    const firstLink = panel.querySelector<HTMLElement>(".brand");
    const currentLink = panel.querySelector<HTMLElement>("[aria-current]:not([hidden] *)");
    (currentLink ?? firstLink)?.focus();

    const handleKey = (event: KeyboardEvent) => {
      if (commandDialog.current?.open) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu();
      }
      if (event.key !== "Tab") return;
      const controls = [
        ...panel.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"),
      ].filter((element) => element.tabIndex >= 0 && !element.closest("[hidden]"));
      const first = controls[0];
      const last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [closeMenu, drawerOpen, offCanvas]);
  useEffect(() => {
    if (!offCanvas) setMenu(false);
  }, [offCanvas]);
  const active = (href: string) => {
    if (href === "/") return /^\/(?:zh-tw\/?|ja\/?)?$/.test(path);
    const route = href.slice(0, -1);
    if (path === route || path.startsWith(href)) return true;
    return href === "/jobs/" && (path.startsWith("/roles/") || /^\/compare\/?$/.test(path));
  };
  const activeGroup = [...navigationGroups, siteGroup].find((group) =>
    group.links.some(
      (item) =>
        active(item.href) ||
        (item.href === courseResourcesLink.href && active(learningPlanLink.href)),
    ),
  );
  const activePrimary = primaryNavigation.find(
    (item) => item.links && (active(item.href) || item.links.some((link) => active(link.href))),
  );
  const expandedGroup =
    groupChoice?.path === path ? groupChoice.id : (activeGroup?.id ?? activePrimary?.href);
  function toggleGroup(id: string) {
    setGroupChoice({ path, id: expandedGroup === id ? null : id });
  }
  const current = t(
    active("/request-access/")
      ? msg("Request workspace access")
      : navigation.find((item) => active(item.href))?.label ??
        (active(courseResourcesLink.href) ? learningPlanLink.label : msg("System architecture")),
  );
  function sidebarLink(item: NavigationLink, activeChild = false) {
    const selected = active(item.href);
    const section = item.href === courseResourcesLink.href && active(learningPlanLink.href);
    const label =
      item.href === courseResourcesLink.href ? courseResourcesLink.sidebarLabel : item.label;
    return (
      <Link
        prefetch={false}
        key={item.href}
        href={item.href}
        onNavigate={() => setMenu(false)}
        className={`nav-item ${selected || section ? "active" : activeChild ? "current-branch" : ""}`}
        aria-current={selected ? "page" : section ? "location" : undefined}
      >
        <item.icon size={18} aria-hidden="true" />
        <span>{t(label)}</span>
        {selected && !("links" in item) && (
          <ChevronRight className="nav-trailing" size={13} aria-hidden="true" />
        )}
      </Link>
    );
  }
  function sidebarGroup(group: NavigationGroup) {
    const expanded = expandedGroup === group.id;
    const panelId = `navigation-${group.id}`;
    return (
      <div className="sidebar-group" key={group.id}>
        <button
          className={`nav-item sidebar-group-trigger ${group.id === activeGroup?.id ? "current-group" : ""}`}
          type="button"
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={() => toggleGroup(group.id)}
        >
          <group.icon size={18} aria-hidden="true" />
          <span>{t(group.label)}</span>
          <ChevronDown
            className="nav-trailing sidebar-group-chevron"
            size={14}
            aria-hidden="true"
          />
        </button>
        <div className="sidebar-group-links" id={panelId} hidden={!expanded}>
          {group.links.map((item) => sidebarLink(item))}
        </div>
      </div>
    );
  }
  return (
    <div className="app-shell ai-shell">
      <SkipLink inert={drawerOpen} />
      <dialog
        ref={commandDialog}
        className="command-dialog"
        onKeyDown={(event) => {
          if (
            event.nativeEvent.isComposing ||
            event.nativeEvent.keyCode === 229 ||
            event.altKey ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            !["ArrowUp", "ArrowDown"].includes(event.key)
          )
            return;
          const elements = Array.from(
            event.currentTarget.querySelectorAll<HTMLElement>("#command-query, nav a"),
          );
          const index = elements.indexOf(event.target as HTMLElement);
          if (index < 0 || elements.length < 2) return;
          event.preventDefault();
          const direction = event.key === "ArrowDown" ? 1 : -1;
          elements[(index + direction + elements.length) % elements.length].focus();
        }}
        onCancel={() => setCommand(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setCommand(false);
        }}
        aria-label={t("Quick navigation")}
      >
        <div className="command-content">
          <div className="section-heading">
            <h2>{t("Quick navigation")}</h2>
            <button className="button secondary" onClick={() => setCommand(false)}>
              {t("Close navigation")}
            </button>
          </div>
          <label htmlFor="command-query">{t("Find a workspace page")}</label>
          <input
            autoFocus
            id="command-query"
            type="search"
            autoComplete="off"
            spellCheck={false}
            placeholder={liveCatalog ? t("Try CV, SQL or PyTorch") : undefined}
            value={commandQuery}
            onChange={(event) => setCommandQuery(event.target.value)}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.nativeEvent.isComposing &&
                event.nativeEvent.keyCode !== 229
              ) {
                event.preventDefault();
                commandDialog.current?.querySelector<HTMLAnchorElement>("nav a")?.click();
              }
            }}
          />
          <nav aria-label={t("Quick navigation")}>
            {pages.map((item) => (
              <Link key={item.href} href={item.href} prefetch={false}>
                <item.icon size={18} aria-hidden="true" />
                <span>{t(item.label)}</span>
                <ArrowUpRight size={14} className="command-result-arrow" aria-hidden="true" />
              </Link>
            ))}
            {practices.length > 0 && (
              <p className="command-practice-label">{t("Practice exercises")}</p>
            )}
            {practices.map((item) => (
              <Link key={item.href} href={item.href} prefetch={false}>
                <BookOpen size={18} aria-hidden="true" />
                <span>{t(item.label)}</span>
                <ArrowUpRight size={14} className="command-result-arrow" aria-hidden="true" />
              </Link>
            ))}
            {searching && !pages.length && !practices.length && (
              <p role="status" className="muted">
                {liveCatalog && !exercises
                  ? t("Loading practice links…")
                  : t("No matching pages. Try a shorter search.")}
              </p>
            )}
          </nav>
        </div>
      </dialog>
      {drawerOpen && <div className="mobile-scrim" onClick={closeMenu} aria-hidden="true" />}
      <div
        id="workspace-navigation"
        ref={sidebar}
        className={`sidebar ${drawerOpen ? "is-open" : ""}`}
        role={drawerOpen ? "dialog" : "complementary"}
        aria-modal={drawerOpen || undefined}
        aria-label={drawerOpen ? t("Main navigation") : undefined}
        inert={offCanvas && !drawerOpen}
      >
        <div className="sidebar-brand-row">
          <Link prefetch={false} href="/" className="brand" onNavigate={() => setMenu(false)}>
            <span className="brand-mark">
              <CircuitBoard size={23} strokeWidth={1.7} aria-hidden="true" />
            </span>
            <span>
              rolefoundry<span className="brand-dot">.</span>
            </span>
          </Link>
          {drawerOpen && (
            <button
              type="button"
              className="icon-button sidebar-dismiss"
              aria-label={t("Close navigation")}
              onClick={closeMenu}
            >
              <X size={20} aria-hidden="true" />
            </button>
          )}
        </div>
        <button
          className="button secondary command-trigger"
          aria-keyshortcuts={shortcutReady ? "Control+K Meta+K" : undefined}
          onClick={() => setCommand(true)}
        >
          <Search size={16} aria-hidden="true" />
          <span>{t("Quick navigation")}</span>
          <kbd aria-hidden="true" title="⌘K / Ctrl K">
            ⌘ K
          </kbd>
        </button>
        <nav className="sidebar-navigation" aria-label={t("Main navigation")}>
          <div className="sidebar-primary">
            {primaryNavigation.map((item) => {
              const activeChild = item.links?.some((link) => active(link.href));
              const expanded = expandedGroup === item.href;
              const panelId = `navigation-${item.href.slice(1, -1)}`;
              return (
                <div key={item.href}>
                  <div className="sidebar-primary-row">
                    {sidebarLink(item, activeChild)}
                    {item.links && (
                      <button
                        className="nav-item sidebar-branch-trigger"
                        type="button"
                        aria-label={t("Pages for {section}", { section: t(item.label) })}
                        aria-controls={panelId}
                        aria-expanded={expanded}
                        onClick={() => toggleGroup(item.href)}
                      >
                        <ChevronDown size={15} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  {item.links && (
                    <div className="sidebar-group-links" id={panelId} hidden={!expanded}>
                      {item.links.map((link) => sidebarLink(link))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {navigationGroups.map(sidebarGroup)}
          <div className="sidebar-bottom">
            {sidebarLink(accountLink)}
            {sidebarGroup(siteGroup)}
          </div>
        </nav>
      </div>
      <div className="main-shell" inert={drawerOpen}>
        <header className="topbar">
          <div className="breadcrumb">
            <button
              ref={menuButton}
              className="icon-button mobile-menu"
              aria-label={menu ? t("Close navigation") : t("Open navigation")}
              aria-expanded={menu}
              aria-controls="workspace-navigation"
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X size={20} /> : <Menu size={20} />}
            </button>
            <PanelsTopLeft size={17} />
            <span>{t("Workspace")}</span>
            <span className="slash">/</span>
            <strong>{current}</strong>
          </div>
          {/^\/jobs\/?$/.test(path) && <div id="catalog-mobile-tools" />}
          <div className="topbar-right">
            <ThemeSwitcher />
            <LocaleSwitcher />
            <span className="demo-pill">
              <span className="status-dot" />
              {connected ? t("Connected workspace") : t("Interactive demo")}
            </span>
            <a
              href="https://github.com/jerry1022/rolefoundry"
              target="_blank"
              rel="noreferrer"
              className="github-link"
            >
              <Github size={17} />
              <span>{t("Star on GitHub")}</span>
              <ArrowUpRight size={14} />
            </a>
          </div>
        </header>
        <main id="main-content" aria-busy={!controlsReady}>
          {storageWarning && (
            <div className="notice warning" role="status">
              {t(
                "Browser storage is unavailable or was reset. Your current changes may only last for this session.",
              )}
            </div>
          )}
          <fieldset className="workspace-controls" disabled={!controlsReady}>
            <legend className="sr-only">{t("Career workspace")}</legend>
            {/* Animate after the route commits; native transition snapshots must not hold up
                navigation from a modal. The persistent shell stays still. */}
            <div key={path} className="route-content">
              {children}
            </div>
          </fieldset>
        </main>
        <footer className="footer">
          <span>
            <CircuitBoard size={14} aria-hidden="true" /> RoleFoundry ·{" "}
            {t("A little more direction.")}
          </span>
          <span>{t("Sample roles. Real learning possibilities.")}</span>
        </footer>
      </div>
    </div>
  );
}
export function Shell({ children }: { children: ReactNode }) {
  return (
    <LocaleProvider>
      <WorkspaceProvider>
        <PointerGlow />
        <NavigationGuardProvider>
          <CatalogReturnProvider>
            <CatalogChecksProvider>
              <ShellContent>{children}</ShellContent>
            </CatalogChecksProvider>
          </CatalogReturnProvider>
        </NavigationGuardProvider>
      </WorkspaceProvider>
    </LocaleProvider>
  );
}
function SkipLink({ inert }: { inert: boolean }) {
  const { t } = useI18n();
  return (
    <a className="skip-link" href="#main-content" inert={inert}>
      {t("Skip to content")}
    </a>
  );
}
