"use client";

import { ArrowUpRight } from "lucide-react";
import { useI18n, translate, type Locale } from "@/lib/i18n";
import { challengeHref, type InterviewChallenge } from "@/modules/learning/interview-challenges";
import { GuardedLink as Link } from "../ui/navigation-guard";
import { prompts } from "./challenge-prompts";
import styles from "./related-challenge.module.css";

// Only accepts editorial records. Private excerpts never become link text or parameters.
export function RelatedChallenge({
  item,
  language,
}: {
  item: InterviewChallenge;
  language?: Locale;
}) {
  const { t, locale } = useI18n();
  const target = language ?? locale;
  return (
    <Link
      className={styles.link}
      prefetch={false}
      target="_blank"
      rel="noopener noreferrer"
      href={challengeHref(item, target)}
    >
      {t("One-minute interview challenge")} ·{" "}
      <span lang={target}>{translate(target, prompts[item.slug].title)}</span>
      <ArrowUpRight aria-hidden="true" size={15} />
      <span className="sr-only"> · {t("Opens in a new tab")}</span>
    </Link>
  );
}
