"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useI18n } from "@/lib/i18n";
import {
  learningRadarSearchSkill,
  learningRadarSearchTopic,
  learningRadarSignInHref,
  radarCatalogSearch,
  type RadarCatalogSearch,
} from "@/modules/jobs/search-link";
import { skillLabel } from "@/modules/skills/model";
import { levelLabels } from "../jobs/job-card";
import { GuardedLink as Link } from "../ui/navigation-guard";

export function RadarSearchOffer({
  disabled,
  onApply,
}: {
  disabled: boolean;
  onApply: (search: RadarCatalogSearch) => boolean;
}) {
  const { t } = useI18n();
  const search = useSearchParams().toString();
  const [handled, setHandled] = useState<string | null>(null);
  const fields = radarCatalogSearch(search);
  const heading = learningRadarSearchSkill(search) || learningRadarSearchTopic(search)
    ? t("Filters from your practice")
    : t("Filters from your job search");
  if (!fields || search === handled) return null;

  const values = [
    fields.q,
    fields.track ? t(fields.track) : null,
    fields.requiredSkill ? `${t("Required skill")} · ${t(skillLabel(fields.requiredSkill))}` : null,
    fields.preferredSkill
      ? `${t("Preferred skill")} · ${t(skillLabel(fields.preferredSkill))}`
      : null,
    fields.workplace ? t(fields.workplace) : null,
    fields.location,
    fields.level ? t(levelLabels[fields.level]) : null,
    fields.freshness
      ? fields.freshness === "employer-confirmed"
        ? t("Employer posting found in the past 7 days")
        : t("Source verified in the past 7 days")
      : null,
    fields.salaryDisclosure ? t("Salary disclosed") : null,
    fields.workAuthorizationDisclosure ? t("Work authorization details stated") : null,
  ].filter(Boolean);
  return (
    <section className="panel section-block" aria-label={heading}>
      <h2>{heading}</h2>
      <div className="tags">
        {values.map((value, index) => (
          <span className="skill-tag" key={index}>
            {value}
          </span>
        ))}
      </div>
      <p>
        {t(
          "Preview these filters with your radar preferences. To keep the new setup, save it in the radar.",
        )}
      </p>
      <div className="button-row">
        <button
          className="button secondary"
          disabled={disabled}
          onClick={() => {
            if (onApply(fields)) setHandled(search);
          }}
        >
          {t("Use these filters")}
        </button>
        <button className="button secondary" onClick={() => setHandled(search)}>
          {t("Cancel")}
        </button>
      </div>
    </section>
  );
}

export function RadarGuestSignIn() {
  const { t } = useI18n();
  const search = useSearchParams().toString();
  const practice = learningRadarSearchSkill(search) ?? learningRadarSearchTopic(search);
  return practice ? (
    <Link href={learningRadarSignInHref(practice)} prefetch={false}>
      {t("Sign in to keep this radar search")}
    </Link>
  ) : (
    <Link href="/account/">{t("Account & privacy")}</Link>
  );
}
