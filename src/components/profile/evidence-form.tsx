"use client";
import { useId, useState } from "react";
import { localizedSkillName, type SkillEntry } from "@/modules/skills/model";
import {
  evidenceContextLimit,
  publicEvidenceSchema,
  type CapabilityEvidence,
  type PublicEvidenceInput,
} from "@/modules/profile/model";
import { practiceFileWarmup } from "@/modules/outcomes/portable-review";
import {
  warmupCourseReference,
  warmupPracticeNotes,
  type PortableWarmup,
} from "@/modules/outcomes/portable-warmup";
import { WarmupDraftImport } from "../outcomes/warmup-draft-import";
import { useDraftFields } from "../ui/use-draft-fields";
import { msg, useI18n } from "@/lib/i18n";

export function EvidenceForm({
  initial,
  ownerId,
  startPortfolio = false,
  warmupPreview,
  draft,
  busy,
  onSave,
  onCancel,
  skillOptions,
  onDirtyChange,
}: {
  initial?: CapabilityEvidence;
  ownerId?: string;
  startPortfolio?: boolean;
  warmupPreview?: PortableWarmup;
  draft?: Extract<PublicEvidenceInput, { source: "portfolio-reference" }>;
  onDirtyChange?: (dirty: boolean) => void;
  skillOptions: SkillEntry[];
  busy: boolean;
  onSave: (value: PublicEvidenceInput) => Promise<void>;
  onCancel: () => void;
}) {
  const { t, locale } = useI18n();
  const formId = useId();
  const [fields, edit] = useDraftFields(
    {
      source:
        (initial?.source as "self-report" | "portfolio-reference") ??
        draft?.source ??
        (startPortfolio ? "portfolio-reference" : "self-report"),
      label: initial?.label ?? draft?.label ?? "",
      context: initial?.context ?? draft?.context ?? "",
      date: (initial?.observedAt ?? draft?.observedAt ?? new Date().toISOString()).slice(0, 10),
      skills: initial?.canonicalSkills ?? initial?.skills ?? draft?.skills ?? [],
      level: initial?.claimedLevel ?? 1,
      url: initial?.url ?? draft?.url ?? "",
    },
    onDirtyChange,
  );
  const { source, label, context, date, skills, level, url } = fields;
  const [error, setError] = useState("");
  const [pendingPreview, setPendingPreview] = useState(warmupPreview);
  const contextTooLong = context.trim().length > evidenceContextLimit;
  return (
    <section className="panel">
      <h2>{initial ? t("Revise evidence") : t("Add a claim or reference")}</h2>
      <p className="muted">
        {t(
          "A self-report or URL does not verify mastery. Scored evidence is created by its source service.",
        )}
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (
            skills.some((id) => skillOptions.find((skill) => skill.id === id)?.status !== "active")
          ) {
            setError(msg("Deselect deprecated skills and choose a current skill before saving."));
            return;
          }
          const parsed = publicEvidenceSchema.safeParse({
            source,
            label,
            context,
            observedAt: `${date}T00:00:00Z`,
            skills,
            ...(source === "self-report" ? { claimedLevel: level } : { url }),
          });
          if (!parsed.success) {
            setError(
              msg(
                "Choose at least one skill and check the fields. Portfolio references require HTTPS without credentials.",
              ),
            );
            return;
          }
          setError("");
          void onSave(parsed.data);
        }}
      >
        <fieldset disabled={busy} className="profile-form-fields">
          <div className="profile-field">
            <label htmlFor={`${formId}-source`}> {t("Evidence type")}</label>
            <select
              id={`${formId}-source`}
              className="text-input"
              value={source}
              disabled={!!initial}
              onChange={(e) => edit({ source: e.target.value as typeof source })}
            >
              <option value="self-report">{t("Self-report")}</option>
              <option value="portfolio-reference">{t("Portfolio reference")}</option>
            </select>
          </div>
          <div className="profile-field">
            <label htmlFor={`${formId}-label`}> {t("Evidence label")}</label>
            <input
              id={`${formId}-label`}
              className="text-input"
              required
              maxLength={160}
              value={label}
              onChange={(e) => edit({ label: e.target.value })}
            />
          </div>
          <div className="profile-field">
            <label htmlFor={`${formId}-context`}> {t("Context")}</label>
            <textarea
              id={`${formId}-context`}
              className="text-input"
              maxLength={evidenceContextLimit}
              aria-invalid={contextTooLong || undefined}
              aria-describedby={contextTooLong ? `${formId}-context-limit` : undefined}
              value={context}
              onChange={(e) => edit({ context: e.target.value })}
            />
            {contextTooLong && (
              <p id={`${formId}-context-limit`} role="alert">
                {t("Shorten the context to {limit} characters before saving.", {
                  limit: evidenceContextLimit,
                })}
              </p>
            )}
          </div>
          {ownerId && !initial && source === "portfolio-reference" && (
            <WarmupDraftImport
              ownerId={ownerId}
              initialPreview={pendingPreview}
              busy={busy}
              onApply={(file, expectedOwner) => {
                if (busy || expectedOwner !== ownerId) return false;
                const warmup = practiceFileWarmup(file);
                const notes = warmupPracticeNotes(warmup.fields, t);
                if (!notes) {
                  setError(msg("This warm-up file has no written notes to import."));
                  return false;
                }
                const course = warmupCourseReference(warmup);
                const resource = course && t("Practice resource: {course}", { course });
                edit({ context: [context.trim(), resource, notes].filter(Boolean).join("\n\n") });
                setPendingPreview(undefined);
                setError("");
                return true;
              }}
            />
          )}
          <div className="profile-field">
            <label htmlFor={`${formId}-date`}> {t("Observation date")}</label>
            <input
              id={`${formId}-date`}
              className="text-input"
              type="date"
              required
              max={new Date().toISOString().slice(0, 10)}
              value={date}
              onChange={(e) => edit({ date: e.target.value })}
            />
          </div>
          <fieldset className="profile-options">
            <legend>{t("Related skills")}</legend>
            {skillOptions.map((option) => (
              <label key={option.id}>
                <input
                  type="checkbox"
                  checked={skills.includes(option.id)}
                  onChange={(e) =>
                    edit({
                      skills: e.target.checked
                        ? [...skills, option.id]
                        : skills.filter((s) => s !== option.id),
                    })
                  }
                />
                {localizedSkillName(option, locale)}
              </label>
            ))}
          </fieldset>
          {source === "self-report" ? (
            <div className="profile-field">
              <label htmlFor={`${formId}-level`}> {t("Self-reported experience")}</label>
              <select
                id={`${formId}-level`}
                className="text-input"
                value={level}
                onChange={(e) => edit({ level: Number(e.target.value) })}
              >
                <option value={0}>{t("Exploring")}</option>
                <option value={1}>{t("Practiced with guidance")}</option>
                <option value={2}>{t("Applied independently")}</option>
                <option value={3}>{t("Applied in several contexts")}</option>
              </select>
            </div>
          ) : (
            <div className="profile-field">
              <label htmlFor={`${formId}-url`}> {t("Portfolio URL")}</label>
              <input
                id={`${formId}-url`}
                className="text-input"
                type="url"
                required
                maxLength={2048}
                placeholder="https://example.com/project"
                value={url}
                onChange={(e) => edit({ url: e.target.value })}
              />
            </div>
          )}
          {error && <p role="alert">{t(error)}</p>}
          <div className="button-row">
            <button className="button primary" type="submit" disabled={contextTooLong}>
              {initial ? t("Save evidence version") : t("Add evidence")}
            </button>
            <button className="button secondary" type="button" onClick={onCancel}>
              {t("Cancel")}
            </button>
          </div>
        </fieldset>
      </form>
    </section>
  );
}
