"use client";
import { GuardedLink as Link, NavigationGuardProvider } from "./ui/navigation-guard";
import "./shell-ai.css";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  BriefcaseBusiness,
  BookOpen,
  Compass,
  CircuitBoard,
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
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  ViewTransition,
  type ReactNode,
} from "react";
import { WorkspaceProvider, useWorkspace } from "@/lib/workspace";
import { courses } from "@/lib/fixtures";
import { LocaleProvider, msg, useI18n } from "@/lib/i18n";
import { LocaleSwitcher } from "./ui/locale-switcher";
import { ThemeSwitcher } from "./ui/theme-switcher";
import { PointerGlow } from "./ui/pointer-glow";

const navigation = [
  { href: "/", label: msg("Overview"), icon: LayoutDashboard },
  { href: "/workspace/", label: msg("Career command center"), icon: CircuitBoard },
  { href: "/showcase/", label: msg("Portfolio showcase"), icon: PanelsTopLeft },
  { href: "/jobs/", label: msg("Discover roles"), icon: Compass },
  { href: "/radar/", label: msg("Personal job radar"), icon: Target },
  { href: "/skills/", label: msg("My skill profile"), icon: Target },
  { href: "/assessments/", label: msg("Skill check"), icon: Sparkles },
  { href: "/interviews/", label: msg("Mock interview"), icon: Sparkles },
  { href: "/matches/", label: msg("Matching & gaps"), icon: Network },
  { href: "/learning/", label: msg("Learning path"), icon: GraduationCap },
  ...(process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true"
    ? [{ href: "/courses/", label: msg("Course resources"), icon: BookOpen }]
    : []),
  { href: "/resume/", label: msg("Resume studio"), icon: FileText },
  { href: "/applications/", label: msg("Applications"), icon: BriefcaseBusiness },
  { href: "/prepare/", label: msg("Application preparation"), icon: FileText },
  { href: "/outcomes/", label: msg("Application outcomes"), icon: BriefcaseBusiness },
  { href: "/projects/", label: msg("Portfolio projects"), icon: PanelsTopLeft },
  { href: "/share/", label: msg("Share selected evidence"), icon: PanelsTopLeft },
  { href: "/feedback/", label: msg("Interview feedback loop"), icon: Sparkles },
  { href: "/dictionary/", label: msg("Skill dictionary"), icon: Network },
  { href: "/account/", label: msg("Account & privacy"), icon: ShieldCheck },
];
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
  const { state, ready, storageWarning } = useWorkspace();
  // Public GET search is usable before browser-only demo storage initializes.
  const controlsReady =
    ready || (process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" && /^\/jobs\/?$/.test(path));
  const [menu, setMenu] = useState(false);
  const [command, setCommand] = useState(false);
  const [commandQuery, setCommandQuery] = useState("");
  const commandDialog = useRef<HTMLDialogElement>(null);
  // Also close when a route changes through another workspace control.
  useEffect(() => setCommand(false), [path]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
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
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  useEffect(() => {
    if (command) {
      commandDialog.current?.showModal();
      setCommandQuery("");
    } else commandDialog.current?.close();
  }, [command]);
  const { t } = useI18n();
  const offCanvas = useMediaQuery("(max-width: 760px)");
  const menuButton = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  // Keyboard users get the same off-canvas behavior as pointer users: focus moves into the
  // open panel, Escape closes it and focus returns to the menu button.
  useEffect(() => {
    if (!menu || !offCanvas) return;
    sidebar.current?.querySelector<HTMLElement>("a, button")?.focus();
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenu(false);
      menuButton.current?.focus();
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [menu, offCanvas]);
  useEffect(() => {
    if (!offCanvas) setMenu(false);
  }, [offCanvas]);
  const active = (href: string) =>
    href === "/"
      ? path === "/"
      : (href === "/jobs/" && path.startsWith("/roles/")) ||
        path.startsWith(href.replace(/\/$/, ""));
  const current = t(
    navigation.find((n) => active(n.href))?.label ||
      (path.startsWith("/admin") ? msg("Catalog studio") : msg("System architecture")),
  );
  return (
    <div className="app-shell ai-shell">
      <dialog
        ref={commandDialog}
        className="command-dialog"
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
            value={commandQuery}
            onChange={(event) => setCommandQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                commandDialog.current?.querySelector<HTMLAnchorElement>("nav a")?.click();
              }
            }}
          />
          <nav aria-label={t("Quick navigation")}>
            {navigation
              .filter((item) =>
                `${t(item.label)} ${item.label}`
                  .toLocaleLowerCase()
                  .includes(commandQuery.toLocaleLowerCase()),
              )
              .map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  onClick={() => setCommand(false)}
                >
                  <item.icon size={18} aria-hidden="true" />
                  <span>{t(item.label)}</span>
                  <ArrowUpRight size={14} className="command-result-arrow" aria-hidden="true" />
                </Link>
              ))}
          </nav>
        </div>
      </dialog>
      {menu && (
        <button
          className="mobile-scrim"
          onClick={() => setMenu(false)}
          aria-label={t("Close navigation")}
        />
      )}
      <aside
        id="workspace-navigation"
        ref={sidebar}
        className={`sidebar ${menu ? "is-open" : ""}`}
        // A closed off-canvas panel must not be reachable by Tab or screen readers.
        inert={offCanvas && !menu}
      >
        <Link prefetch={false} href="/" className="brand" onClick={() => setMenu(false)}>
          <span className="brand-mark">
            <CircuitBoard size={23} strokeWidth={1.7} aria-hidden="true" />
          </span>
          <span>
            rolefoundry<span className="brand-dot">.</span>
          </span>
        </Link>
        <div className="workspace-tag">
          <span className="status-dot" /> {t("YOUR NEXT CHAPTER")}
        </div>
        <button className="button secondary command-trigger" onClick={() => setCommand(true)}>
          <Search size={16} aria-hidden="true" />
          <span>{t("Quick navigation")}</span>
          <kbd aria-hidden="true" title="⌘K / Ctrl K">
            ⌘ K
          </kbd>
        </button>
        <p className="nav-label">{t("WORKSPACE")}</p>
        <nav aria-label={t("Main navigation")}>
          {navigation.map((item) => (
            <Link
              prefetch={false}
              key={item.href}
              href={item.href}
              onClick={() => setMenu(false)}
              className={`nav-item ${active(item.href) ? "active" : ""}`}
              aria-current={active(item.href) ? "page" : undefined}
            >
              <item.icon size={19} />
              <span>{t(item.label)}</span>
              <span className="nav-trailing">
                {!connected && item.href === "/learning/" && (
                  <span className="nav-count">{courses.length}</span>
                )}
                {active(item.href) && <ChevronRight size={13} aria-hidden="true" />}
              </span>
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <CircuitBoard className="tiny-star" size={22} strokeWidth={1.4} aria-hidden="true" />
            <h3>
              {t("Built for your")}
              <br />
              {t("next possibility.")}
            </h3>
            <p>
              {t("Small steps. Real skills.")}
              <br />
              {t("A career that fits.")}
            </p>
            <Link prefetch={false} href="/learning/" onClick={() => setMenu(false)}>
              {t("Find your next step")} <ArrowUpRight size={15} />
            </Link>
          </div>
          <Link
            prefetch={false}
            className={`nav-item ${active("/architecture/") ? "active" : ""}`}
            href="/architecture/"
            onClick={() => setMenu(false)}
          >
            <Network size={18} />
            {t("Architecture")}
          </Link>
          <Link
            prefetch={false}
            className={`nav-item ${active("/admin/") ? "active" : ""}`}
            href="/admin/"
            onClick={() => setMenu(false)}
          >
            <Settings2 size={18} />
            {t("Catalog studio")}
          </Link>
          <a
            className="nav-item"
            href="https://github.com/jerry1022/rolefoundry"
            target="_blank"
            rel="noreferrer"
          >
            <Github size={18} />
            {t("Open source")} <ArrowUpRight size={14} />
          </a>
          <div className="sidebar-profile">
            <span className="avatar">{connected ? "R" : state.name.slice(0, 1).toUpperCase()}</span>
            <div>
              <strong>
                {connected ? t("Career workspace") : t("{name}’s workspace", { name: state.name })}
              </strong>
              <small>{connected ? t("Account & privacy") : t("Local demo account")}</small>
            </div>
            <span className="profile-dots">···</span>
          </div>
        </div>
      </aside>
      <div className="main-shell">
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
            {/* Keyed by route so each navigation animates the page out and the next one in;
                the shell around it stays still (see "Route transitions" in globals.css). */}
            <ViewTransition key={path} enter="page-in" exit="page-out" default="none">
              <div className="route-content">{children}</div>
            </ViewTransition>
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
        <SkipLink />
        <PointerGlow />
        <NavigationGuardProvider>
          <ShellContent>{children}</ShellContent>
        </NavigationGuardProvider>
      </WorkspaceProvider>
    </LocaleProvider>
  );
}
function SkipLink() {
  const { t } = useI18n();
  return (
    <a className="skip-link" href="#main-content">
      {t("Skip to content")}
    </a>
  );
}
