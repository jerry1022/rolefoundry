"use client";
import { useId } from "react";
import { useI18n } from "@/lib/i18n";
import { invitationText } from "@/components/interview/sample-text";
import { GuardedLink } from "../ui/navigation-guard";
import styles from "./report-budget.module.css";

export function ReportInvitation({ copy }: { copy?: ReturnType<typeof invitationText> }) {
  const { t } = useI18n();
  const labels = copy ?? invitationText(t);
  if (process.env.NEXT_PUBLIC_IDENTITY_ENABLED !== "true") return null;
  return (
    <div className={styles.invitation}>
      <h2>{labels.heading}</h2>
      <p>{labels.description}</p>
      <p>{labels.cost}</p>
      <GuardedLink href="/request-access/" prefetch={false} className="button primary">
        {labels.action}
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
