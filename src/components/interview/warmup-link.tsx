"use client";
import { useId } from "react";
import { useI18n } from "@/lib/i18n";
import { GuardedLink } from "../ui/navigation-guard";
import styles from "./report-budget.module.css";

export function ReportInvitation() {
  const { t } = useI18n();
  if (process.env.NEXT_PUBLIC_IDENTITY_ENABLED !== "true") return null;
  return (
    <div className={styles.invitation}>
      <h2>{t("Want feedback on your own answers?")}</h2>
      <p>
        {t(
          "Request a workspace invitation to practice five questions. When AI feedback is available, you can review your consent and allowance before generating a report.",
        )}
      </p>
      <p>{t("Applying for access is free. Extra report credits are optional where offered.")}</p>
      <GuardedLink href="/request-access/" prefetch={false} className="button primary">
        {t("Request workspace access")}
      </GuardedLink>
    </div>
  );
}

export function InterviewWarmupLink() {
  const { t } = useI18n(),
    id = useId();
  return (
    <section className="notice" aria-labelledby={id}>
      <h2 id={id}>{t("Practice without an account")}</h2>
      <p>
        {t(
          "A local written rehearsal with self-review and download. No account or AI request is needed.",
        )}
      </p>
      <a className="button secondary" href={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/warmup/`}>
        {t("Open interview warm-up")}
      </a>
      <ReportInvitation />
    </section>
  );
}
