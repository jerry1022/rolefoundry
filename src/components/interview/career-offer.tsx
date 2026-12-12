"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { loadMessages, translate, useI18n } from "@/lib/i18n";
import { careerInterviewPath } from "@/modules/jobs/career-interview";
import { getCareerPath, type CareerPathId } from "@/lib/career-paths";
import type { InterviewLocale } from "@/modules/interview/model";

type CareerOfferProps = {
  language: InterviewLocale;
  disabled: boolean;
  current: string;
  onApply: (text: string) => void;
};

export function InterviewCareerOffer(props: CareerOfferProps) {
  const path = careerInterviewPath(useSearchParams());
  return path ? <CareerPreview key={`${path}:${props.language}`} path={path} {...props} /> : null;
}

function CareerPreview({
  language,
  path,
  current,
  disabled,
  onApply,
}: CareerOfferProps & { path: CareerPathId }) {
  const { t } = useI18n();
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void Promise.all([loadMessages(language), import("@/lib/career-paths-zh-tw")]).then(
      ([, { localizedCareerPath }]) => {
        if (!active) return;
        const career = localizedCareerPath(getCareerPath(path), language);
        setPreview([translate(language, career.title), career.work, ...career.learning].join("\n"));
      },
      () => {
        if (active) setPreview("");
      },
    );
    return () => {
      active = false;
    };
  }, [language, path]);
  if (preview === null) return <p role="status">{t("Loading public role context…")}</p>;
  if (!preview)
    return (
      <p role="status">
        {t("This job could not be loaded. You can enter interview context yourself.")}
      </p>
    );
  const applied = current === preview;
  return (
    <section className="notice interview-career-offer">
      <h3>{t("Career focus from your warm-up")}</h3>
      <p className="interview-transcript" lang={language}>
        {preview}
      </p>
      <p>
        {t(
          "Only the career guide text above will be copied. Your warm-up answers and recording stay on the original page. You can edit the text before starting.",
        )}
      </p>
      <button
        type="button"
        className="button secondary"
        disabled={disabled || applied}
        onClick={() => {
          if (
            current &&
            !window.confirm(t("Replace the current interview context with this career focus?"))
          )
            return;
          onApply(preview);
        }}
      >
        {applied ? t("Career focus added") : t("Use this career focus")}
      </button>
    </section>
  );
}
