"use client";
import { useI18n } from "@/lib/i18n";
import type { PublicEvidence } from "@/modules/outcomes/sharing";
export function EvidenceView({ value }: { value: PublicEvidence }) {
  const { t } = useI18n();
  return (
    <div className="preparation-evidence">
      {value.facts.map((fact, i) => (
        <article key={i}>
          <span className="tag">
            {fact.state === "completed"
              ? t("Owner-reported complete")
              : fact.state === "in-progress"
                ? t("In progress")
                : fact.state === "learning"
                  ? t("Learning goal")
                  : t("Owner-confirmed statement")}
          </span>
          <p style={{ whiteSpace: "pre-wrap" }}>{fact.text}</p>
        </article>
      ))}
      {value.projects.map((project, i) => (
        <article key={i}>
          <h3>{project.title}</h3>
          <span className="tag">
            {project.completed ? t("Owner-reported complete") : t("In progress")}
          </span>
          <p>
            <a
              href={project.url}
              target="_blank"
              rel="noopener noreferrer"
              referrerPolicy="no-referrer"
            >
              {t("Open selected project evidence")}
            </a>
          </p>
        </article>
      ))}
    </div>
  );
}
