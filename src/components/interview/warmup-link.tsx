"use client";
import { useId } from "react";
import { useI18n } from "@/lib/i18n";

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
    </section>
  );
}
