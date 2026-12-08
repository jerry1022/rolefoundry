"use client";

import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { PublishedJob } from "@/modules/jobs/model";
import { preparationFromSelectedRequirements } from "@/modules/outcomes/job-draft";
import type { PacketInput } from "@/modules/outcomes/model";

export function PreparationRequirements({
  job,
  busy,
  onUse,
}: {
  job: PublishedJob;
  busy: boolean;
  onUse: (input: PacketInput) => void;
}) {
  const { t, locale } = useI18n();
  const [selected, setSelected] = useState<number[]>([]);
  const draft = preparationFromSelectedRequirements(job, locale, selected);

  return (
    <fieldset className="preparation-requirements" disabled={busy}>
      <legend>{t("Choose published requirements")}</legend>
      <p>
        {t(
          "The full posting is too long for one draft. Choose the requirements to use in place of your current draft. This resets resume links, the letter and checklist selections.",
        )}
      </p>
      <div className="preparation-requirement-options">
        {job.requirements.map((requirement, index) => (
          <label className="preparation-check" key={index}>
            <input
              type="checkbox"
              checked={selected.includes(index)}
              onChange={(event) => {
                const checked = event.currentTarget.checked;
                setSelected((current) =>
                  checked ? [...current, index] : current.filter((item) => item !== index),
                );
              }}
            />
            <span>
              <strong>
                {requirement.priority === "mandatory" ? t("Mandatory") : t("Preferred")}
              </strong>
              {" · "}
              <span lang="en">{requirement.text}</span>
            </span>
          </label>
        ))}
      </div>
      {!!selected.length && !draft && (
        <p role="status">
          {t("This selection is too long. Choose fewer requirements to continue.")}
        </p>
      )}
      <button
        className="button secondary"
        type="button"
        disabled={!draft}
        onClick={() => {
          if (draft) onUse(draft);
        }}
      >
        {t("Use selected requirements")}
      </button>
    </fieldset>
  );
}
