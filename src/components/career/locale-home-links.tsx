"use client";
import { useEffect } from "react";
import { useI18n, type Locale } from "@/lib/i18n";
import { homeLocalePaths } from "@/lib/home-locales";
export function LocaleHomeLinks({ locale }: { locale: Locale }) {
  const { setLocale } = useI18n();
  useEffect(() => setLocale(locale), [locale, setLocale]);
  return (
    <nav className="button-row" aria-label={locale === "ja" ? "言語" : "語言"}>
      {(
        [
          ["en", "English"],
          ["zh-TW", "繁體中文"],
          ["ja", "日本語"],
        ] as const
      ).map(([value, label]) => (
        <a
          key={value}
          href={homeLocalePaths[value]}
          lang={value}
          hrefLang={value}
          aria-current={value === locale ? "page" : undefined}
          onClick={() => setLocale(value)}
          className="text-link"
        >
          {label}
        </a>
      ))}
    </nav>
  );
}
