"use client";
import Link from "next/link";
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
      <Link prefetch={false} className="button secondary" href="/warmup/">
        {t("Open interview warm-up")}
      </Link>
    </section>
  );
}
