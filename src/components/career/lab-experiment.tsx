"use client";
import { useState } from "react";
import { Download } from "lucide-react";
import { type CareerPathId } from "@/lib/career-paths";
import { downloadFile } from "@/lib/download-file";
import { useI18n } from "@/lib/i18n";
import { labTrial } from "@/modules/learning/lab-trials";
import { firstCourse } from "@/modules/learning/role-finder";
import CaseStudy from "./case-study";
import type { StudyDrafts, StudyNotes } from "@/modules/learning/case-study";
import { interviewQuestion, trialPrompts } from "./trial-prompts";
import styles from "./lab-experiment.module.css";

export default function LabExperiment({
  id,
  title,
  url,
  course,
  drafts,
  update,
}: {
  id: CareerPathId;
  title: string;
  url: string;
  course: string;
  drafts: StudyDrafts[CareerPathId];
  update: (index: 0 | 1, notes: StudyNotes) => void;
}) {
  const { locale, t } = useI18n();
  const [index, setIndex] = useState<0 | 1>();
  const { setup, variants, metrics } = trialPrompts[id];
  const baseline = labTrial(id, "original");
  const result = index === undefined ? undefined : labTrial(id, index === 0 ? "first" : "second");
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  function save() {
    if (index === undefined || !result) return;
    const study = new URL(course);
    study.searchParams.set("utm_campaign", "portfolio_comparison");
    const lines = [
      title + " · " + t("Practice on fictional data"),
      url,
      "",
      t(setup),
      t(variants[index]),
      t("Original") + " → " + t("New result"),
      ...metrics.map(
        (k, i) => t(k) + "  " + number.format(baseline[i]) + " → " + number.format(result[i]),
      ),
      "",
      t("Explain it in an interview"),
      t(interviewQuestion(id, index)),
      "",
      t("What I would test next"),
      "",
      "",
      "DeepLearning.AI · " + firstCourse[id].title,
      study.href,
    ];
    downloadFile(
      "rolefoundry-" + id + "-comparison.txt",
      lines.join("\n") + "\n",
      "text/plain;charset=utf-8",
    );
  }
  return (
    <div className={styles.trial}>
      <p>{t(setup)}</p>
      <div className={styles.switches}>
        {variants.map((variant, i) => (
          <button
            type="button"
            key={variant}
            aria-pressed={i === index}
            onClick={() => setIndex(i === 0 ? 0 : 1)}
          >
            {t(variant)}
          </button>
        ))}
      </div>
      <div aria-live="polite" aria-atomic="true">
        <dl>
          {metrics.map((key, i) => (
            <div key={key}>
              <dt>{t(key)}</dt>
              <dd>
                <span>
                  <small>{t("Original")}</small>
                  {number.format(baseline[i])}
                </span>
                <span aria-hidden="true">→</span>
                <span>
                  <small>{t("New result")}</small>
                  {result ? number.format(result[i]) : "—"}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
      {index !== undefined && result && (
        <>
          <strong>{t("Explain it in an interview")}</strong>
          <p>{t(interviewQuestion(id, index))}</p>
          <button type="button" onClick={save}>
            <Download size={16} aria-hidden="true" />
            {t("Download the comparison")}
          </button>
          <CaseStudy
            id={id}
            title={title}
            index={index}
            origin={new URL(url).origin}
            notes={drafts?.[index] ?? ["", "", ""]}
            update={(notes) => update(index, notes)}
          />
        </>
      )}
    </div>
  );
}
