"use client";

import { useState } from "react";
import { useI18n, useLocaleChange } from "@/lib/i18n";
import { downloadFile } from "@/lib/download-file";
import type { ComparisonJob } from "@/modules/jobs/comparison";
import {
  publicRoleRequirementHref,
  requirementPracticeHref,
} from "@/modules/jobs/requirement-focus";
import { useDetailsOpen } from "./use-details-open";
import styles from "./comparison-reply.module.css";

type Draft = { kind: "example" | "question" | "practice"; note: string };

export function ComparisonReply({
  jobs,
  notListed,
  publicUrl,
}: {
  jobs: ComparisonJob[];
  notListed: (job: ComparisonJob) => boolean;
  publicUrl: (path: string) => string;
}) {
  const { locale, t } = useI18n();
  const { loading, failed } = useLocaleChange();
  const { details, open, setOpen } = useDetailsOpen();
  const [role, setRole] = useState("");
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [notice, setNotice] = useState<{ text: string; copied: boolean }>();
  const roles = jobs.filter((job) => job.requirements.some((group) => group.items.length));
  const job = roles.find((job) => job.id === role);
  const index = selected[role] ?? "";
  const item = job?.requirements
    .flatMap((group) => group.items)
    .find((req) => String(req.index) === index);
  const key = [locale, job?.versionId, index].join("/");
  const draft: Draft = drafts[key] ?? { kind: "example", note: "" };
  function edit(next: Draft) {
    setNotice(undefined);
    setDrafts((prev) => ({ ...prev, [key]: next }));
  }
  const kinds = {
    example: t("Example worth showing"),
    question: t("Question for the employer"),
    practice: t("What to practice next"),
  };
  const prompt = {
    example: t("Which project or result could demonstrate this skill?"),
    question: t("What should the applicant clarify before applying?"),
    practice: t("What could they build or rehearse in 20 minutes?"),
  };
  function priority(value: "mandatory" | "preferred") {
    return value === "mandatory" ? t("Mandatory requirements") : t("Preferred requirements");
  }
  const warning = job && notListed(job) ? t("Posting was not found at the employer") : "";
  const text =
    open && job && item && draft.note.trim()
      ? [
          [job.company, job.title].join(" · ").replace(/\s+/g, " "),
          warning,
          priority(item.priority) + "\n" + item.text,
          publicUrl(publicRoleRequirementHref(job, item.index)),
          kinds[draft.kind] + "\n" + draft.note.trim(),
          draft.kind === "practice"
            ? t("Practice this requirement") +
              "\n" +
              publicUrl(requirementPracticeHref(job, item.index))
            : "",
        ]
          .filter(Boolean)
          .join("\n\n")
      : "";
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setNotice({ text, copied: true });
    } catch {
      setNotice({ text, copied: false });
    }
  }
  if (!roles.length) return null;
  return (
    <details ref={details} className={styles.panel} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{t("Give feedback on one role")}</summary>
      {open && (
        <div className={styles.body}>
          <p className="muted">
            {t(
              "Drafts stay on this page. Copy one suggestion to send it yourself. Leave out personal details.",
            )}
          </p>
          <label>
            {t("Role to review")}
            <select
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                setNotice(undefined);
              }}
            >
              <option value="">{t("Choose a role to review")}</option>
              {roles.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.company} · {j.title}
                </option>
              ))}
            </select>
          </label>
          {job && (
            <>
              <strong>
                {job.company} · {job.title}
              </strong>
              {warning && <p role="status">{warning}</p>}
              <label>
                {t("Requirement for feedback")}
                <select
                  value={index}
                  onChange={(e) => {
                    setSelected({ ...selected, [role]: e.target.value });
                    setNotice(undefined);
                  }}
                >
                  <option value="">{t("Choose a requirement to discuss")}</option>
                  {job.requirements.map(
                    (group) =>
                      group.items.length > 0 && (
                        <optgroup key={group.priority} label={priority(group.priority)}>
                          {group.items.map((req) => (
                            <option key={req.index} value={req.index}>
                              {req.text}
                            </option>
                          ))}
                        </optgroup>
                      ),
                  )}
                </select>
              </label>
            </>
          )}
          {item && (
            <>
              <blockquote lang="en">{item.text}</blockquote>
              <label>
                {t("Type of suggestion")}
                <select
                  value={draft.kind}
                  onChange={(e) => edit({ ...draft, kind: e.target.value as Draft["kind"] })}
                >
                  {Object.entries(kinds).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {prompt[draft.kind]}
                <textarea
                  rows={3}
                  autoComplete="off"
                  value={draft.note}
                  maxLength={1000}
                  onChange={(e) => edit({ ...draft, note: e.target.value })}
                />
              </label>
              {text && (
                <label>
                  {t("Reply preview")}
                  <textarea
                    readOnly
                    rows={8}
                    value={text}
                    onFocus={(e) => e.currentTarget.select()}
                  />
                </label>
              )}
              <div className="button-row">
                <button
                  type="button"
                  className="button primary"
                  disabled={!text || !!loading || !!failed}
                  onClick={copy}
                >
                  {t("Copy reply")}
                </button>
                <button
                  type="button"
                  className="button secondary"
                  disabled={!text || !!loading || !!failed}
                  onClick={() =>
                    downloadFile("rolefoundry-reply.txt", text, "text/plain;charset=utf-8")
                  }
                >
                  {t("Download reply (TXT)")}
                </button>
              </div>
              {notice?.text === text && text && (
                <p role="status">
                  {notice.copied
                    ? t("Reply copied. Paste it into your conversation.")
                    : t("Select the preview to copy it manually, or download the reply.")}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </details>
  );
}
