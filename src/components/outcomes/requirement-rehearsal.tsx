"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Timer } from "lucide-react";
import { msg, useI18n } from "@/lib/i18n";
import { downloadFile } from "@/lib/download-file";
import { requirementWorkshop } from "@/lib/requirement-workshops";
import { workSampleCopy } from "@/lib/course-work-sample-copy";
import {
  courseWorkSamplePageHref,
  courseWorkSamplesForRequirement,
} from "@/modules/learning/course-work-samples";
import type { RequirementEvidence } from "@/modules/outcomes/planner";
import { GuardedLink as Link } from "../ui/navigation-guard";
import styles from "./requirement-rehearsal.module.css";

const cues = [
  msg("15 sec · What was the goal and what constrained you?"),
  msg("30 sec · What did you do yourself, and why this approach?"),
  msg("15 sec · What did you observe, and what remains uncertain?"),
];

function followUpFor({ skillIds }: RequirementEvidence) {
  if (skillIds.includes("sql"))
    return msg("How did you check for missing or duplicated rows in the result?");
  if (skillIds.includes("rag"))
    return msg("How did you tell a retrieval error from an answer that ignored the evidence?");
  if (skillIds.includes("python"))
    return msg("Which input broke your code, and how did you make sure the fix held?");
  if (skillIds.includes("evaluation"))
    return msg("What baseline did you use, and where did the comparison break down?");
  if (skillIds.includes("product"))
    return msg("What user behavior would make you reconsider the decision?");
  return msg("What would have changed your decision, and what evidence would you need?");
}

export function RequirementRehearsal({
  requirements,
  catalog,
}: {
  requirements: RequirementEvidence[];
  catalog: boolean;
}) {
  const { t, fmt } = useI18n();
  const rank = (item: RequirementEvidence) =>
    item.priority === "mandatory" ? 0 : item.priority === "preferred" ? 1 : 2;
  const choices = [...requirements].sort((a, b) => rank(a) - rank(b));
  const [index, setIndex] = useState(0);
  const [follow, setFollow] = useState(false);
  const [remaining, setRemaining] = useState(60);
  const [deadline, setDeadline] = useState<number | null>(null);
  useEffect(() => {
    if (deadline === null) return;
    const handle = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) setDeadline(null);
    }, 250);
    return () => window.clearInterval(handle);
  }, [deadline]);

  const selected = choices[index] ?? choices[0];
  if (!selected) return null;
  const [project] = courseWorkSamplesForRequirement(selected);
  const resource = project
    ? { path: courseWorkSamplePageHref(project), label: workSampleCopy[project].title }
    : requirementWorkshop(selected);
  const question = t(project ? workSampleCopy[project].question : followUpFor(selected));
  const duration = follow ? 30 : 60;
  const prompt = t(
    "Describe a real example related to this requirement. If you are still learning, describe a practice project and name its limits.",
  );
  const stage = remaining > 45 ? 0 : remaining > 15 ? 1 : 2;
  function reset(next: boolean) {
    setDeadline(null);
    setRemaining(next ? 30 : 60);
    setFollow(next);
  }
  function download() {
    const text = [
      t("Rehearse one requirement"),
      "",
      selected.text,
      "",
      prompt,
      ...cues.map((cue) => t(cue)),
      "",
      t("Follow-up · 30 seconds"),
      question,
      ...(catalog && resource
        ? [
            "",
            t(resource.label),
            new URL(
              (process.env.NEXT_PUBLIC_BASE_PATH ?? "") + resource.path,
              window.location.origin,
            ).href,
          ]
        : []),
    ].join("\n");
    downloadFile("rolefoundry-rehearsal.txt", text, "text/plain;charset=utf-8");
  }
  return (
    <details
      className={styles.rehearsal}
      onToggle={(event) => {
        if (!event.currentTarget.open) setDeadline(null);
      }}
    >
      <summary>
        <Timer size={18} aria-hidden="true" />
        {t("Rehearse one requirement")}
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <p className="muted">
        {t(
          "Try a one-minute answer and a follow-up. The timer does not record audio or grade you.",
        )}
      </p>
      <label>
        {t("Choose an excerpt to rehearse")}
        <select
          value={index}
          onChange={(event) => {
            setIndex(Number(event.target.value));
            reset(false);
          }}
        >
          {choices.map(({ start, text, priority }, i) => (
            <option value={i} key={start}>
              {i + 1} ·{" "}
              {priority ? (priority === "mandatory" ? t("Mandatory") : t("Preferred")) + " · " : ""}
              {[...text].slice(0, 72).join("")}
            </option>
          ))}
        </select>
      </label>
      <blockquote>{selected.text}</blockquote>
      <strong>{follow ? t("Follow-up · 30 seconds") : t("First answer · 60 seconds")}</strong>
      <p>{follow ? question : prompt}</p>
      {!follow && (
        <ol>
          {cues.map((cue, i) => (
            <li key={cue} aria-current={stage === i && remaining > 0 ? "step" : undefined}>
              {t(cue)}
            </li>
          ))}
        </ol>
      )}
      <div className={styles.time}>
        <span role="timer" aria-label={t("Rehearsal time remaining")}>
          {t("{seconds} seconds remaining", { seconds: fmt.number(remaining) })}
        </span>
        <progress
          max={duration}
          value={duration - remaining}
          aria-label={t("Rehearsal progress")}
        />
      </div>
      <div className="button-row">
        <button
          type="button"
          className="button primary"
          onClick={() => {
            if (deadline !== null) {
              setDeadline(null);
              return;
            }
            const seconds = remaining || duration;
            setRemaining(seconds);
            setDeadline(performance.now() + seconds * 1000);
          }}
        >
          {deadline !== null
            ? t("Pause timer")
            : remaining > 0 && remaining < duration
              ? t("Resume timer")
              : t("Start timer")}
        </button>
        <button type="button" className="button secondary" onClick={() => reset(follow)}>
          {t("Reset timer")}
        </button>
        <button type="button" className="button secondary" onClick={() => reset(!follow)}>
          {follow ? t("Return to first answer") : t("Try the follow-up")}
        </button>
      </div>
      <p role="status">
        {remaining === 0 ? t("Time is up. What evidence could you explain more clearly?") : ""}
      </p>
      <div className={styles.links}>
        <button className="text-link" type="button" onClick={download}>
          {t("Download this excerpt and questions (TXT)")}
        </button>
        {catalog && resource && (
          <Link
            href={resource.path}
            prefetch={false}
            target="_blank"
            rel="noopener noreferrer"
            className="text-link"
          >
            {t(resource.label)}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </Link>
        )}
      </div>
    </details>
  );
}
