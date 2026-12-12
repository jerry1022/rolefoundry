"use client";
import { Languages } from "lucide-react";
import { locales, useI18n, useLocaleChange, type Locale } from "@/lib/i18n";

import { homeLanguageTarget } from "@/lib/home-locales";

const names: Record<Locale, string> = { en: "English", "zh-TW": "繁體中文", ja: "日本語" };
const labels: Record<Locale, string> = { en: "EN", "zh-TW": "中文", ja: "日本語" };

/** Native language names remain recognizable in every locale. */
export function LocaleSwitcher() {
  const { locale, setLocale, t } = useI18n();
  const { loading, failed } = useLocaleChange();
  const notice = loading
    ? t("Switching to {language}…", { language: names[loading] })
    : failed
      ? t("Could not load {language}. Select it again to retry.", { language: names[failed] })
      : "";
  return (
    <div className="locale-switcher" role="group" aria-label={t("Language")}>
      <Languages size={15} aria-hidden="true" />
      {locales.map((value) => (
        <button
          key={value}
          type="button"
          lang={value}
          aria-busy={loading === value || undefined}
          title={loading === value || failed === value ? notice : undefined}
          aria-pressed={locale === value}
          className={locale === value ? "selected" : ""}
          onClick={() => {
            setLocale(value);
            if (process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true") {
              const target = homeLanguageTarget(
                location.pathname,
                value,
                process.env.NEXT_PUBLIC_BASE_PATH || "",
              );
              if (target && target !== location.pathname)
                location.assign(target + (location.hash === "#openings" ? "#openings" : ""));
            }
          }}
        >
          {labels[value]}
          {failed === value && <span aria-hidden="true">!</span>}
          <span className="sr-only">{names[value]}</span>
        </button>
      ))}
      <span className="sr-only" aria-live="polite">
        {notice}
      </span>
    </div>
  );
}
