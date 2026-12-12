"use client";

import { useState } from "react";
import { downloadFile } from "@/lib/download-file";
import { useI18n } from "@/lib/i18n";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";

export function RequirementInquiry({
  job,
  index,
  edit,
  onEdit,
}: {
  job: PublishedJob;
  index: number;
  edit?: string;
  onEdit: (value: string) => void;
}) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<{ value: string; copied: boolean }>();
  const requirement = job.requirements[index];
  const message =
    edit ??
    [
      t(
        "Hello, I’m interested in the {title} role at {company}. I have a question about this part of the posting.",
        {
          title: localizedJobText(job, locale).title,
          company: job.company,
        },
      ),
      requirement.text,
      requirement.priority === "mandatory"
        ? t(
            "What would you need to see from an applicant to confirm they meet this requirement? Would a work sample help?",
          )
        : t(
            "How often does this come up on the team? Could someone develop this skill after joining?",
          ),
      t("Thank you for your time."),
    ].join("\n\n");

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setNotice({ value: message, copied: true });
    } catch {
      setNotice({ value: message, copied: false });
    }
  }

  return (
    <div className="role-inquiry">
      <button
        type="button"
        className="text-link"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {t("Draft a question about this requirement")}
      </button>
      {open && (
        <>
          <label>
            {t("Message for the hiring team")}
            <textarea
              rows={9}
              maxLength={5000}
              value={message}
              onChange={(event) => {
                onEdit(event.target.value);
                setNotice(undefined);
              }}
            />
          </label>
          <p className="muted">
            {t(
              "Each language has a separate draft on this page. Review it before sharing. Nothing is sent or added to the checklist file.",
            )}
          </p>
          <div className="button-row">
            <button
              className="button secondary"
              type="button"
              disabled={!message.trim()}
              onClick={copy}
            >
              {t("Copy question")}
            </button>
            <button
              className="button secondary"
              type="button"
              disabled={!message.trim()}
              onClick={() =>
                downloadFile("rolefoundry-inquiry.txt", message, "text/plain;charset=utf-8")
              }
            >
              {t("Download question (TXT)")}
            </button>
          </div>
          {notice?.value === message && (
            <p role="status">
              {notice.copied
                ? t("Question copied. Check the recipient before sending.")
                : t("Copy is unavailable. Select the text or download the question.")}
            </p>
          )}
        </>
      )}
    </div>
  );
}
