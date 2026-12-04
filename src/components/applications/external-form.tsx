"use client";
import "./external-form.css";
import { useState } from "react";
import { useI18n, msg } from "@/lib/i18n";
import { externalTrackSchema, type ExternalTrackInput } from "@/modules/applications/model";
export function ExternalApplicationForm({
  busy,
  onCreate,
}: {
  busy: boolean;
  onCreate: (value: ExternalTrackInput) => Promise<boolean>;
}) {
  const { t } = useI18n();
  const [title, setTitle] = useState(""),
    [company, setCompany] = useState(""),
    [url, setUrl] = useState(""),
    [error, setError] = useState("");
  return (
    <details className="panel application-add external-application-form">
      <summary>
        <strong>{t("Track a role from elsewhere")}</strong>
      </summary>
      <p className="muted">
        {t(
          "Privately record a role from a company website, referral or another job board. This creates preparation only. The listing and link are not independently checked or published to the catalog.",
        )}
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const parsed = externalTrackSchema.safeParse({
            title,
            company,
            externalUrl: url.trim() || null,
          });
          if (!parsed.success) {
            setError(
              msg(
                "Enter a role title, company and an optional valid HTTPS link without embedded credentials.",
              ),
            );
            return;
          }
          setError("");
          if (await onCreate(parsed.data)) {
            setTitle("");
            setCompany("");
            setUrl("");
          }
        }}
      >
        <fieldset disabled={busy}>
          <label>
            {t("External role title")}
            <input
              aria-label={t("External role title")}
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </label>
          <label>
            {t("External company")}
            <input
              aria-label={t("External company")}
              maxLength={200}
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              required
            />
          </label>
          <label>
            {t("External role link (optional)")}
            <input
              aria-label={t("External role link (optional)")}
              type="url"
              maxLength={2048}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </label>
          {error && (
            <p role="alert" className="notice">
              {t(error)}
            </p>
          )}
          <button className="button primary" type="submit">
            {t("Save private external role")}
          </button>
        </fieldset>
      </form>
    </details>
  );
}
