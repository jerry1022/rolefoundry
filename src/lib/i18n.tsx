"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { Messages } from "./messages/zh-TW/types";

export const locales = ["en", "zh-TW", "ja"] as const;
export type Locale = (typeof locales)[number];
const KEY = "rolefoundry.locale.v1";
type Vars = Record<string, string | number>;

/**
 * Marks a message defined outside a component (navigation, option lists). It returns the
 * English key unchanged; render it with `t(value)`. `npm run i18n:check` collects these.
 */
export const msg = (source: string) => source;

/**
 * Loaded catalogues. English is the source text; translated catalogues are fetched on demand. English
 * visitors never download it, and the provider switches locale only after it has loaded.
 */
const catalogues: Partial<Record<Locale, Messages>> = {};
const pending: Partial<Record<Locale, Promise<Messages>>> = {};

/** Loads (once) the messages for a locale; resolves immediately for English. */
export async function loadMessages(locale: Locale) {
  if (locale === "en" || catalogues[locale]) return;
  pending[locale] ??=
    locale === "ja"
      ? import("./messages/ja/index").then((module) => module.ja)
      : import("./messages/zh-TW/index").then((module) => module.zhTW);
  try {
    catalogues[locale] = await pending[locale];
  } finally {
    delete pending[locale];
  }
}

/** English source strings are the keys; a missing (or not yet loaded) translation falls back. */
export function translate(locale: Locale, source: string, vars?: Vars) {
  const template = catalogues[locale]?.[source] ?? source;
  return vars
    ? template.replace(/\{(\w+)\}/g, (match: string, name: string) =>
        name in vars ? String(vars[name]) : match,
      )
    : template;
}

export function formatters(locale: Locale, timeZone?: string) {
  const number = new Intl.NumberFormat(locale);
  const fields = { year: "numeric", month: "short", day: "numeric" } as const;
  const date = new Intl.DateTimeFormat(locale, { ...fields, timeZone });
  const calendarDay = new Intl.DateTimeFormat(locale, { ...fields, timeZone: "UTC" });
  const compact = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 });
  const list = new Intl.ListFormat(locale, { style: "long", type: "conjunction" });
  return {
    number: (value: number) => number.format(value),
    date: (value: string | number | Date) => {
      const parsed = new Date(value);
      if (Number.isNaN(parsed.getTime())) return "";
      // A day without a time (such as a planned follow-up) stays on that day everywhere.
      const dayOnly = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
      return (dayOnly ? calendarDay : date).format(parsed);
    },
    percent: (value: number) =>
      new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 }).format(
        value / 100,
      ),
    list: (values: string[]) => list.format(values),
    /** Monthly TWD range from whole-dollar bounds, e.g. NT$90k–140k or NT$9萬–14萬. */
    monthlyRange: (low: number, high: number) =>
      locale !== "en"
        ? `NT$${compact.format(low)}–${compact.format(high)} / 月`
        : `NT$${Math.round(low / 1000)}k–${Math.round(high / 1000)}k / month`,
  };
}

type Context = {
  locale: Locale;
  setLocale: (locale: Locale, options?: {remember: boolean}) => void;
  t: (source: string, vars?: Vars) => string;
  fmt: ReturnType<typeof formatters>;
};
const I18nContext = createContext<Context | null>(null);

// Consumers that only need translated copy keep a stable context during a request.
type LocaleChange = { loading: Locale | null; failed: Locale | null };
const idle: LocaleChange = { loading: null, failed: null };
const LocaleChangeContext = createContext<LocaleChange>(idle);
export function useLocaleChange() {
  return useContext(LocaleChangeContext);
}

// Match the server during hydration, then show timestamps in the visitor's time zone.
// This also works when a visitor opens an SSR checklist before the scripts load.
const subscribe = () => () => {};
const browserZone = () => undefined;
const serverZone = () => "UTC";

export function LocaleProvider({ children }: { children: ReactNode }) {
  const timeZone = useSyncExternalStore(subscribe, browserZone, serverZone);
  // Static export renders English first; the stored preference is applied after hydration.
  const [locale, setState] = useState<Locale>("en");
  // The most recent request wins if a slow catalogue load finishes after a newer choice.
  const [change, setChange] = useState(idle);
  const requested = useRef(0);
  const apply = useCallback(async (next: Locale) => {
    const request = ++requested.current;
    if (next !== "en" && !catalogues[next]) {
      setChange({ loading: next, failed: null });
      try {
        await loadMessages(next);
      } catch {
        if (requested.current === request) setChange({ loading: null, failed: next });
        return;
      }
    }
    if (requested.current === request) {
      setState(next);
      setChange(idle);
    }
  }, []);
  useEffect(() => {
    try {
      // A localized public entry can request a language before the parent effect.
      if (requested.current) return;
      const stored = localStorage.getItem(KEY);
      if (locales.includes(stored as Locale)) void apply(stored as Locale);
    } catch {
      // Storage may be unavailable; English remains usable.
    }
  }, [apply]);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  const setLocale = useCallback(
    (next: Locale, options?: {remember:boolean}) => {
      void apply(next);
      if (options?.remember === false) return;
      try {
        localStorage.setItem(KEY, next);
      } catch {
        // Preference lasts for this session only.
      }
    },
    [apply],
  );
  const value = useMemo<Context>(
    () => ({
      locale,
      setLocale,
      t: (source, vars) => translate(locale, source, vars),
      fmt: formatters(locale, timeZone),
    }),
    [locale, setLocale, timeZone],
  );
  return (
    <I18nContext.Provider value={value}>
      <LocaleChangeContext.Provider value={change}>{children}</LocaleChangeContext.Provider>
    </I18nContext.Provider>
  );
}

const fallback: Context = {
  locale: "en",
  setLocale: () => {},
  t: (source, vars) => translate("en", source, vars),
  fmt: formatters("en"),
};
/** Components outside the provider (isolated tests, private screens) render English. */
export function useI18n() {
  return useContext(I18nContext) ?? fallback;
}

/** A late Suspense boundary can hydrate after the provider has restored a saved language.
 * Match the English server render on that first pass, then read the current context. */
export function useStreamedI18n(): Pick<Context, "locale" | "t"> {
  const current = useI18n();
  return useSyncExternalStore(subscribe, () => current, () => fallback);
}
