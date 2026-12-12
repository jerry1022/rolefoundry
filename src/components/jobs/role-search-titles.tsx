"use client";
import { useState } from "react";
import { Copy } from "lucide-react";
import { locales, useI18n } from "@/lib/i18n";
import { careerPaths, type CareerPathId } from "@/modules/jobs/specializations";
import { roleSearchTitles } from "@/modules/jobs/role-search-titles";
import styles from "./role-search-titles.module.css";

export function RoleSearchTitles({ initial }: { initial?: CareerPathId }) {
  const { t } = useI18n();
  const [path, setPath] = useState(initial);
  return (
    <details className={styles.panel}>
      <summary>{t("Job titles to try in three languages")}</summary>
      <label>
        {t("Choose a direction for job titles")}
        <select
          value={path ?? ""}
          autoComplete="off"
          onChange={(event) => setPath(careerPaths.find((p) => p.id === event.target.value)?.id)}
        >
          <option value="" disabled>
            —
          </option>
          {careerPaths.map(({ id, title }) => (
            <option key={id} value={id}>
              {t(title)}
            </option>
          ))}
        </select>
      </label>
      {path && <TitleOptions key={path} path={path} />}
    </details>
  );
}

function TitleOptions({ path }: { path: CareerPathId }) {
  const { t, locale } = useI18n();
  const [result, setResult] = useState<{ value: string; success: boolean } | null>(null);
  const [pending, setPending] = useState(false);
  const ordered = [locale, ...locales.filter((code) => code !== locale)];
  const terms = roleSearchTitles[path];
  const all = ordered
    .flatMap((code) => terms[code])
    .map((title) => `"${title}"`)
    .join(" OR ");
  async function copy(value: string) {
    setResult(null);
    setPending(true);
    try {
      await navigator.clipboard.writeText(value);
      setResult({ value, success: true });
    } catch {
      setResult({ value, success: false });
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <p>
        {t(
          "Try one title on a job board or copy all six for a search that supports OR. These examples do not indicate open positions.",
        )}
      </p>
      {ordered.map((code) => (
        <div className={styles.group} key={code}>
          <strong lang={code}>
            {code === "en" ? "English" : code === "ja" ? "日本語" : "繁體中文"}
          </strong>
          {terms[code].map((title) => (
            <button
              key={title}
              type="button"
              className="button secondary"
              disabled={pending}
              onClick={() => void copy(title)}
            >
              <Copy size={15} aria-hidden="true" />
              <span className="sr-only">{t("Copy title")} </span>
              <span lang={code}>{title}</span>
            </button>
          ))}
        </div>
      ))}
      <button
        type="button"
        className="button secondary"
        disabled={pending}
        onClick={() => void copy(all)}
      >
        {t("Copy all six with OR")}
      </button>
      <div role="status">
        {result &&
          (result.success ? (
            <p>
              {t("Copied search text")} · {result.value}
            </p>
          ) : (
            <>
              <p>
                {t(
                  "Automatic copy is unavailable. Select the search text below to copy it manually.",
                )}
              </p>
              <textarea
                rows={4}
                aria-label={t("Job title search text")}
                readOnly
                value={result.value}
                onFocus={(event) => event.currentTarget.select()}
              />
            </>
          ))}
      </div>
    </>
  );
}
