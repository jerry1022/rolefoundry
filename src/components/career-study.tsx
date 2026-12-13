import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import type { CareerPathId } from "@/lib/career-paths";
import { careerWarmup } from "@/lib/career-warmup";
import { useI18n } from "@/lib/i18n";
import styles from "./career-study.module.css";

export function CareerStudy({ path }: { path: CareerPathId }) {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const items = careerWarmup[path];
  const item = items[index];
  const linkProps = { prefetch: false, target: "_blank", rel: "noopener noreferrer" } as const;
  const newTab = <span className="sr-only"> · {t("Opens in a new tab")}</span>;
  return (
    <section className={styles.study} aria-labelledby="career-study-heading">
      <div className={styles.row}>
        <h3 id="career-study-heading">{t("Choose an interview question to study")}</h3>
        <div className={styles.buttons}>
          {items.map(({ question }, i) => (
            <button
              key={question}
              type="button"
              aria-pressed={i === index}
              aria-label={t("Practice question {n}", { n: i + 1 })}
              onClick={() => setIndex(i)}
            >
              {i + 1}
            </button>
          ))}
        </div>
      </div>
      <p aria-live="polite" aria-atomic="true">
        {t(item.question)}
      </p>
      <Link
        className="text-link"
        {...linkProps}
        href={`/courses/?${new URLSearchParams({ q: item.course })}`}
      >
        <span>
          {t("Related DeepLearning.AI course")} · <span lang="en">{item.course}</span>
          {newTab}
        </span>
        <ArrowUpRight size={15} aria-hidden="true" />
      </Link>
      <div className={styles.row}>
        <Link
          className="button secondary"
          {...linkProps}
          href={`/warmup/?path=${path}&prompt=${index + 1}`}
        >
          {t("Practice this question")}
          {newTab}
        </Link>
        {item.exercise && (
          <Link className="text-link" {...linkProps} href={item.exercise}>
            {t("Try a related hands-on exercise")}
            {newTab}
          </Link>
        )}
      </div>
    </section>
  );
}
