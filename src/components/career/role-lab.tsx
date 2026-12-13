"use client";
import { Download } from "lucide-react";
import { msg, useI18n } from "@/lib/i18n";
import { downloadFile } from "@/lib/download-file";
import { careerWarmup } from "@/lib/career-warmup";
import { getCareerPath, type CareerPathId } from "@/lib/career-paths";
import { firstCourse, roleCourseHref, roleFinderHref } from "@/modules/learning/role-finder";
import { roleLabs, roleLabCsv } from "@/modules/learning/role-labs";
import { roleNotebook } from "@/modules/learning/role-notebook";
import styles from "./role-lab.module.css";

export const briefs: Record<CareerPathId, { title: string; task: string }> = {
  "ai-llm-applications": {
    title: msg("Flag unsupported answers"),
    task: msg(
      "Check whether a correct-looking answer actually had supporting text. Add one case where the assistant refuses despite having the right passage.",
    ),
  },
  "machine-learning": {
    title: msg("Compare churn alerts"),
    task: msg(
      "Compare a model with a baseline that never predicts churn. Try a threshold of 0.40 and explain the trade-off between misses and false alarms.",
    ),
  },
  "data-analytics-science": {
    title: msg("Audit conversion rates"),
    task: msg(
      "Compare events and unique visitors as denominators. Add a repeat conversion and explain why the ranking might change.",
    ),
  },
  "data-engineering": {
    title: msg("Replay an order import"),
    task: msg(
      "Load a batch twice and keep the latest revision per source and order. Add two conflicting rows with the same revision. How should you handle them?",
    ),
  },
  "mlops-platform": {
    title: msg("Check a latency budget"),
    task: msg(
      "Use nearest-rank p95 with a 250 ms limit. Move one slow request to the fastest bucket and explain how sample size affects the decision.",
    ),
  },
  "computer-vision-edge": {
    title: msg("Inspect missed defects"),
    task: msg(
      "Compare bright and dim scenes. Try 0.40 instead of 0.50 and report missed defects, false alarms and the slowest frame.",
    ),
  },
  "ai-product-consulting": {
    title: msg("Scope a support pilot"),
    task: msg(
      "Include human review time. Assume each rework adds six minutes. Would you include urgent requests in the pilot?",
    ),
  },
  "ai-automation-operations": {
    title: msg("Route invoice exceptions"),
    task: msg(
      "Trace a missing amount and a duplicate. Add a corrected document and design a rule for reopening a review.",
    ),
  },
  "ai-research": {
    title: msg("Pair experiment runs"),
    task: msg(
      "Compare runs sharing a random seed and report the unpaired one. Add its missing result and see whether your conclusion changes.",
    ),
  },
  "ai-design-content": {
    title: msg("Review AI rewrites"),
    task: msg(
      "Compare two versions for changed facts or tone. Add a rewrite that passes both checks but still changes the meaning.",
    ),
  },
};
export default function RoleLab({
  id,
  origin,
  compact,
}: {
  id: CareerPathId;
  origin: string;
  compact?: boolean;
}) {
  const { t, locale } = useI18n();
  const title = t(briefs[id].title),
    task = t(briefs[id].task);
  const note = t(
    "These rows are fictional. Label your results as practice and explain what you changed.",
  );
  const first = firstCourse[id];
  const prompt = careerWarmup[id][first.prompt - 1];
  const filename = "rolefoundry-" + id;
  function saveNotebook() {
    const course = new URL(roleCourseHref(id));
    course.searchParams.set("utm_campaign", "portfolio_lab");
    const doc = roleNotebook(id, {
      intro: [
        "# " + title,
        t(getCareerPath(id).title),
        "**" + note + "**",
        task,
        "## " + t("Run the example and its checks"),
      ].join("\n\n"),
      extension: [
        "## " + t("Change one thing"),
        task,
        t(
          "Keep the original result. Add your experiment below, then describe the difference, one limitation and the next test.",
        ),
      ].join("\n\n"),
      study: [
        "## " + t("Rehearse this interview question"),
        t(prompt.question),
        t(prompt.hint),
        "[" +
          t("Rehearse this interview question") +
          "](" +
          origin +
          "/warmup/?path=" +
          id +
          "&prompt=" +
          first.prompt +
          ")",
        "[DeepLearning.AI · " + first.title + "](" + course.href + ")",
        "[RoleFoundry · " +
          t(getCareerPath(id).title) +
          "](" +
          origin +
          roleFinderHref(locale, id) +
          ")",
      ].join("\n\n"),
    });
    downloadFile(filename + ".ipynb", doc, "application/x-ipynb+json");
  }
  return (
    <div className={styles.lab}>
      {!compact && <h3>{title}</h3>}
      <p>{task}</p>
      {!compact && <p>{note}</p>}
      {!compact && <LabTable id={id} title={title} />}
      <p>
        {t(
          "Use the CSV in a spreadsheet, or run the notebook in Jupyter with Python 3. It includes the same data and uses only the standard library.",
        )}
      </p>
      <div className={styles.actions}>
        <button
          type="button"
          onClick={() => downloadFile(filename + ".csv", roleLabCsv(id), "text/csv;charset=utf-8")}
        >
          <Download size={17} aria-hidden="true" />
          {t("Download sample CSV")}
        </button>
        <button type="button" onClick={saveNotebook}>
          <Download size={17} aria-hidden="true" />
          {t("Download Python notebook")}
        </button>
      </div>
    </div>
  );
}

export function LabTable({ id, title }: { id: CareerPathId; title: string }) {
  const [header, ...rows] = roleLabs[id].csv.split("\n").map((row) => row.split(","));
  return (
    <div className={styles.lab}>
      <div className={styles.scroll} role="region" aria-label={title} tabIndex={0}>
        <table lang="en">
          <thead>
            <tr>
              {header.map((col) => (
                <th key={col} scope="col">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                {row.map((cell, j) => (
                  <td key={j}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
