"use client";

import Link from "next/link";
import { useState } from "react";
import { stageWorkshopPortfolioDraft } from "@/lib/workshop-portfolio-transfer";
import { workshopPortfolioRoutes } from "@/modules/outcomes/work-sample-portfolio";
import { downloadFile } from "@/lib/download-file";
import { msg, useI18n } from "@/lib/i18n";
import { portableWarmupSchema, serializeWarmupDraft } from "@/modules/outcomes/portable-warmup";
import { PageHeading } from "../ui/page-heading";
import { PracticeRoleRequirement } from "./practice-role-requirement";
import { PracticeRelatedRoles } from "./practice-related-roles";

const course = { title: "AI for Everyone", lesson: "Building AI Projects" };
const scenario = msg(
  "Fictional pilot. A support team wants to cut handling time without missing urgent tickets.",
);
const question = msg("Which support triage pilot would you run, and what would make you stop it?");
const options = {
  manual: { label: msg("Manual baseline"), minutes: 8, missed: 0 },
  assisted: { label: msg("AI suggestions with human confirmation"), minutes: 5.5, missed: 0 },
  automated: { label: msg("Automatic AI triage"), minutes: 3, missed: 2 },
};
type Decision = keyof typeof options;
const choices = Object.keys(options) as Decision[];
const notes = {
  context: msg("What user problem and constraint matter?"),
  action: msg("Why this option, and who checks urgent tickets?"),
  evidence: msg("What do these 50 cases tell you, and what remains unknown?"),
  next: msg("What pilot limit and rollback trigger would you set?"),
};
type Field = keyof typeof notes;
const fields = Object.keys(notes) as Field[];
const feedback = {
  manual: msg(
    "The baseline avoids missed urgent tickets and saves no time. Use it as the comparison and fallback.",
  ),
  assisted: msg(
    "This option saves 2.5 minutes per ticket with zero urgent misses in the sample. Start with a limited pilot and retain human confirmation.",
  ),
  automated: msg(
    "Automatic triage misses urgent tickets in the sample. That fails the safety threshold even though it saves more time.",
  ),
};

export function AiProductPilot() {
  const { t, fmt, locale } = useI18n();
  const [decision, setDecision] = useState<Decision | null>(null);
  const [review, setReview] = useState(false);
  const [transferFailed, setTransferFailed] = useState(false);
  const [brief, setBrief] = useState({ context: "", action: "", evidence: "", next: "" });

  const ready = review && fields.every((field) => brief[field].trim());
  const draft =
    ready &&
    decision &&
    portableWarmupSchema.safeParse({
      format: "rolefoundry-interview-warmup",
      version: 2,
      locale,
      role: null,
      course,
      question: t(question),
      fields: {
        ...brief,
        context: `${t(scenario)}\n${brief.context.trim()}`,
        action: `${t(options[decision].label)}\n${brief.action.trim()}`,
      },
      checked: [],
    });

  const instructions = t(
    "Each option was tested on the same 50 fictional support tickets. A pilot must save at least two minutes per ticket and miss zero urgent tickets in this test.",
  );
  const metrics = (choice: Decision) =>
    t("Average minutes per ticket {time} · Urgent tickets missed {missed}", {
      time: fmt.number(options[choice].minutes),
      missed: fmt.number(options[choice].missed),
    });

  function decisionNotes(choice: Decision) {
    const lines = [
      t("Decide whether to launch an AI pilot"),
      course.title + " · " + course.lesson,
      "https://www.deeplearning.ai/courses/ai-for-everyone/",
      "",
      t(scenario),
      instructions,
      ...choices.map((key) => t(options[key].label) + " · " + metrics(key)),
      "",
      t("My pilot decision") + " · " + t(options[choice].label),
      ...fields.flatMap((key) => ["", t(notes[key]), brief[key].trim()]),
      "",
      t("Feedback on the fictional case"),
      t(feedback[choice]),
      "",
    ];
    downloadFile("rolefoundry-pilot-decision.txt", lines.join("\n"), "text/plain;charset=utf-8");
  }

  return (
    <div className="learning-workspace">
      <PageHeading
        eyebrow={t("Learning path")}
        title={t("Decide whether to launch an AI pilot")}
        description={t(scenario)}
        action={
          <Link className="button secondary" href="/courses/">
            {t("Course resources")}
          </Link>
        }
      />
      <PracticeRoleRequirement topic="ai-product-pilot" />
      <section
        className="panel learning-product-pilot"
        aria-label={t("AI product pilot worksheet")}
      >
        <p>
          <a
            className="text-link"
            href="https://www.deeplearning.ai/courses/ai-for-everyone/"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span lang="en">{course.title}</span>
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </a>{" "}
          · <span lang="en">{course.lesson}</span>
        </p>
        <p>{instructions}</p>
        <fieldset>
          <legend>{t("Choose a pilot based on the evidence")}</legend>
          {choices.map((choice) => (
            <label className="learning-product-choice" key={choice}>
              <input
                type="radio"
                name="product-pilot-choice"
                checked={decision === choice}
                onChange={() => {
                  setTransferFailed(false);
                  setDecision(choice);
                  setReview(false);
                }}
              />
              <span>
                <strong>{t(options[choice].label)}</strong>
                <span>{metrics(choice)}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <button
          className="button secondary"
          type="button"
          disabled={!decision}
          onClick={() => setReview(true)}
        >
          {t("Check the pilot decision")}
        </button>
        <div role="status">{review && decision && <p>{t(feedback[decision])}</p>}</div>
        <fieldset className="learning-product-brief">
          <legend>{t("Write your interview brief")}</legend>
          {fields.map((key) => (
            <label key={key}>
              {t(notes[key])}
              <textarea
                className="text-input"
                rows={3}
                maxLength={800}
                value={brief[key]}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setBrief((previous) => ({ ...previous, [key]: value }));
                }}
              />
            </label>
          ))}
        </fieldset>
        <p>
          {t(
            "Review a decision and fill all four prompts to download a reusable draft. Your notes stay in this tab until you download them.",
          )}
        </p>
        <div className="button-row">
          <button
            className="button primary"
            type="button"
            disabled={!draft || !draft.success}
            onClick={() => {
              if (draft && draft.success)
                downloadFile(
                  "rolefoundry-ai-product-pilot.json",
                  serializeWarmupDraft(draft.data),
                  "application/json;charset=utf-8",
                );
            }}
          >
            {t("Download reusable draft (JSON)")}
          </button>
          {draft && draft.success && decision && (
            <button
              type="button"
              className="button secondary"
              onClick={() => decisionNotes(decision)}
            >
              {t("Download decision notes (TXT)")}
            </button>
          )}
        </div>
        {draft && draft.success && process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && (
          <>
            <p className="muted">
              {t(
                "Preview your four answers and the fictional scenario in this tab, even if you need to sign in. Review them before adding anything to your profile.",
              )}
            </p>
            <Link
              className="text-link"
              href={workshopPortfolioRoutes["ai-product-pilot"].href}
              prefetch={false}
              onNavigate={(event) => {
                if (!stageWorkshopPortfolioDraft("ai-product-pilot", draft.data)) {
                  event.preventDefault();
                  setTransferFailed(true);
                }
              }}
            >
              {t("Preview my answers in my portfolio")}
            </Link>
            {transferFailed && (
              <p role="alert">
                {t(
                  "This browser could not carry your answers to the preview. Download the JSON draft to keep your work.",
                )}
              </p>
            )}
          </>
        )}
      </section>
      <PracticeRelatedRoles skill="product" />
    </div>
  );
}
