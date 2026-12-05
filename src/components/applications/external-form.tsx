"use client";
import "./external-form.css";
import { useEffect, useRef, useState } from "react";
import { useI18n, msg } from "@/lib/i18n";
import { externalTrackSchema, type ExternalTrackInput } from "@/modules/applications/model";
export function ExternalApplicationForm({
  busy,
  initiallyOpen,
  prefill,
  onCreate,
  onDirtyChange,
}: {
  busy: boolean;
  initiallyOpen: boolean;
  prefill: ExternalTrackInput | null;
  onDirtyChange: (dirty: boolean) => void;
  onCreate: (value: ExternalTrackInput) => Promise<boolean>;
}) {
  const { t } = useI18n();
  const empty = { title: "", company: "", url: "" };
  const initialDraft = prefill
    ? { title: prefill.title, company: prefill.company, url: prefill.externalUrl ?? "" }
    : empty;
  const [draft, setDraft] = useState(initialDraft),
    [error, setError] = useState("");
  const titleInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (initiallyOpen) titleInput.current?.focus();
  }, [initiallyOpen]);
  const { title, company, url } = draft;
  function change(fields: Partial<typeof draft>) {
    const next = { ...draft, ...fields };
    setDraft(next);
    onDirtyChange(
      next.title !== initialDraft.title ||
        next.company !== initialDraft.company ||
        next.url !== initialDraft.url,
    );
  }
  return (
    <details
      className="panel application-add external-application-form"
      open={initiallyOpen || undefined}
    >
      <summary>
        <strong>{t("Track a role from elsewhere")}</strong>
      </summary>
      <p className="muted">
        {t(
          "Privately record a role from a company website, referral or another job board. This creates preparation only. The listing and link are not independently checked or published to the catalog.",
        )}
      </p>
      {prefill && (
        <p className="notice">{t("Review the role details from this link before saving.")}</p>
      )}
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
            setDraft(empty);
            onDirtyChange(false);
          }
        }}
      >
        <fieldset disabled={busy}>
          <label>
            {t("External role title")}
            <input
              ref={titleInput}
              aria-label={t("External role title")}
              maxLength={200}
              value={title}
              onChange={(e) => change({ title: e.target.value })}
              required
            />
          </label>
          <label>
            {t("External company")}
            <input
              aria-label={t("External company")}
              maxLength={200}
              value={company}
              onChange={(e) => change({ company: e.target.value })}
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
              onChange={(e) => change({ url: e.target.value })}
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
