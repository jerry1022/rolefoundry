"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { workSampleCopy } from "@/lib/course-work-sample-copy";
import {
  courseWorkSampleCatalogHref,
  courseWorkSamples,
  type CourseWorkSample,
} from "@/modules/learning/course-work-samples";
import { PageHeading } from "../ui/page-heading";

export function CourseWorkSampleLanding({
  sample,
  practiceHref,
}: {
  sample: CourseWorkSample;
  practiceHref?: string;
}) {
  const { t } = useI18n();
  const copy = workSampleCopy[sample];
  const course = courseWorkSamples[sample];

  return (
    <div className="section-block">
      <PageHeading
        eyebrow={t("Independent course practice")}
        title={t(copy.title)}
        description={course.search}
        action={
          practiceHref && (
            <Link className="button primary" href={practiceHref} prefetch={false}>
              {t("Start the interview project")}
            </Link>
          )
        }
      />
      <section className="panel section-block">
        <h2>{t("Practice prompt")}</h2>
        <p>{t(copy.prompt)}</p>
        <h2>{t("Completion criteria")}</h2>
        <p>{t(copy.criteria)}</p>
        <h2>{t("Interview rehearsal question")}</h2>
        <p>{t(copy.question)}</p>
      </section>
      <div className="learning-actions">
        {copy.starter && (
          <a
            className="button secondary"
            href={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}${copy.starter.path}`}
            download
          >
            {t(copy.starter.label)}
          </a>
        )}
        <Link href={courseWorkSampleCatalogHref(sample)} prefetch={false} className="text-link">
          {t("Find the course in the catalog")}
        </Link>
      </div>
    </div>
  );
}
