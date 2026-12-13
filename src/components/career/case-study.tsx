"use client";
import { useEffect, useState } from "react";
import { ArrowUpRight, BriefcaseBusiness, Download, FileText } from "lucide-react";
import { getCareerPath, type CareerPathId } from "@/lib/career-paths";
import { useI18n } from "@/lib/i18n";
import { caseStudyPage, type StudyNotes } from "@/modules/learning/case-study";
import { interviewQuestion, trialPrompts } from "./trial-prompts";
import styles from "./case-study.module.css";

function CaseFile({ html, name }: { html: string; name: string }) {
  const { t } = useI18n();
  const [file, setFile] = useState<{ html: string; url: string }>();
  useEffect(() => {
    const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
    setFile({ html, url });
    return () => URL.revokeObjectURL(url);
  }, [html]);
  if (!file || file.html !== html) return null;
  return (
    <div className={styles.actions}>
      <a href={file.url} target="_blank" rel="noopener noreferrer">
        <FileText size={17} aria-hidden />
        {t("Open print preview")}
      </a>
      <a href={file.url} download={name}>
        <Download size={17} aria-hidden />
        {t("Save offline page (.html)")}
      </a>
    </div>
  );
}

export default function CaseStudy({
  id,
  index,
  origin,
  title,
  notes,
  update,
}: {
  id: CareerPathId;
  index: 0 | 1;
  origin: string;
  title: string;
  notes: StudyNotes;
  update: (notes: StudyNotes) => void;
}) {
  const { t, locale } = useI18n();
  const { method, metrics, variants, hints } = trialPrompts[id];
  const done = notes.filter((v) => v.trim()).length;
  const fields = [
    [t("What would you recommend?"), t("Use a number above to explain your choice.")],
    [t("What is still uncertain?"), t("Name one thing this sample cannot tell you.")],
    [t("What I would test next"), t("Describe a check that could change your mind.")],
  ];
  const page =
    done === 3
      ? caseStudyPage(
          id,
          index,
          locale,
          origin,
          {
            title,
            role: t(getCareerPath(id).title),
            practice: t("Practice on fictional data"),
            setup: t(method),
            change: t(variants[index]),
            question: t(interviewQuestion(id, index)),
            metrics: [t(metrics[0]), t(metrics[1])],
            original: t("Original"),
            result: t("New result"),
            headings: [
              t("My recommendation"),
              t("Limits of this sample"),
              t("What I would test next"),
            ],
            tryCase: t("Try this case on RoleFoundry"),
            study: t("Further study on DeepLearning.AI"),
          },
          notes,
        )
      : undefined;
  return (
    <section className={styles.editor} aria-labelledby="study-heading">
      <details className={styles.hint} key={index}>
        <summary>{t("Check your reasoning")}</summary>
        <p>{t(hints[index])}</p>
      </details>
      <details className={styles.draft}>
        <summary id="study-heading">{t("Build a case study from this comparison")}</summary>
        <p>
          {t(
            "Drafts stay on this page and disappear when you leave or reload it. Leave out personal details.",
          )}
        </p>
        <strong className={styles.condition}>{t(variants[index])}</strong>
        {fields.map(([label, hint], i) => (
          <label key={i}>
            {label}
            <textarea
              rows={3}
              maxLength={480}
              autoComplete="off"
              spellCheck={false}
              value={notes[i]}
              placeholder={hint}
              onChange={(event) => {
                const next: StudyNotes = [...notes];
                next[i] = event.target.value;
                update(next);
              }}
            />
          </label>
        ))}
        <div className={styles.progress} role="status">
          <div aria-hidden="true">
            {notes.map((v, i) => (
              <span key={i} data-filled={Boolean(v.trim())} />
            ))}
          </div>
          {t("{done} of 3 sections written", { done })}
        </div>
        {page && (
          <>
            <p>
              {t(
                "Only this comparison and your three notes go into the case study. To save a PDF, open the preview and choose Print in your browser.",
              )}
            </p>
            <CaseFile html={page} name={`rolefoundry-${id}-${index + 1}-${locale}.html`} />
          </>
        )}
        <a href={`/jobs/?specialization=${id}`} target="_blank" rel="noopener noreferrer">
          <BriefcaseBusiness size={16} aria-hidden />
          {t("Browse jobs in this field")}
          <ArrowUpRight size={15} aria-hidden />
        </a>
      </details>
    </section>
  );
}
