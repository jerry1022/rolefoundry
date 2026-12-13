"use client";
import { Download } from "lucide-react";
import { briefs } from "@/lib/lab-briefs";
import { useI18n } from "@/lib/i18n";
import { downloadFile } from "@/lib/download-file";
import { careerWarmup } from "@/lib/career-warmup";
import { getCareerPath, type CareerPathId } from "@/lib/career-paths";
import { firstCourse, roleCourseHref, roleFinderHref } from "@/modules/learning/role-finder";
import { roleLabs, roleLabCsv } from "@/modules/learning/role-labs";
import { roleNotebook } from "@/modules/learning/role-notebook";
import styles from "./role-lab.module.css";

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
