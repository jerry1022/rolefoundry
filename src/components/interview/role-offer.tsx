"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { z } from "zod";
import { createCatalogClient } from "@/modules/jobs/adapters/http-client";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import { interviewRoleContextLimit } from "@/modules/interview/model";
import { useI18n } from "@/lib/i18n";

const catalog = createCatalogClient();
type Offer = { status: "loading" } | { status: "error" } | { status: "ready"; job: PublishedJob };

function interviewRoleId(search: string) {
  const params = new URLSearchParams(search);
  const ids = params.getAll("job");
  if (
    search.length > 4096 ||
    ids.length !== 1 ||
    params.has("session") ||
    params.has("application")
  )
    return null;
  const id = z.uuid().safeParse(ids[0]);
  return id.success ? id.data.toLowerCase() : null;
}

function RoleRequest({ onChange }: { onChange: (offer: Offer | null) => void }) {
  const search = useSearchParams().toString();
  useEffect(() => {
    if (!new URLSearchParams(search).has("job")) {
      onChange(null);
      return;
    }
    const id = interviewRoleId(search);
    if (!id) {
      onChange({ status: "error" });
      return;
    }
    let cancelled = false;
    onChange({ status: "loading" });
    void catalog
      .find(id)
      .then((job) => {
        if (cancelled) return;
        onChange(
          job.id === id && job.sources.some((source) => !source.isDemo)
            ? { status: "ready", job }
            : { status: "error" },
        );
      })
      .catch(() => {
        if (!cancelled) onChange({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [search, onChange]);
  return null;
}

export function InterviewRoleOffer({
  disabled,
  onApply,
}: {
  disabled: boolean;
  onApply: (context: string) => boolean;
}) {
  const { t, locale } = useI18n();
  const [offer, setOffer] = useState<Offer | null>(null);
  return (
    <>
      <Suspense fallback={null}>
        <RoleRequest onChange={setOffer} />
      </Suspense>
      {offer?.status === "loading" && <p role="status">{t("Loading public role context…")}</p>}
      {offer?.status === "error" && (
        <p className="notice" role="status">
          {t("This job could not be loaded. You can enter interview context yourself.")}
        </p>
      )}
      {offer?.status === "ready" && (
        <RequirementOffer
          key={offer.job.versionId}
          job={offer.job}
          title={localizedJobText(offer.job, locale)}
          disabled={disabled}
          onApply={(context) => {
            if (interviewRoleId(location.search) === offer.job.id && onApply(context))
              setOffer(null);
          }}
        />
      )}
    </>
  );
}

function RequirementOffer({
  job,
  title,
  disabled,
  onApply,
}: {
  job: PublishedJob;
  title: Pick<ReturnType<typeof localizedJobText>, "lang" | "title">;
  disabled: boolean;
  onApply: (context: string) => void;
}) {
  const { t } = useI18n();
  const [selected, setSelected] = useState<number[]>([]);
  const priorities = { mandatory: t("Mandatory"), preferred: t("Preferred") };
  const context = [
    `${title.title} · ${job.company}`,
    ...job.requirements
      .filter((_, i) => selected.includes(i))
      .map((requirement) => `- ${priorities[requirement.priority]}: ${requirement.text}`),
  ].join("\n");
  return (
    <section className="panel interview-role-offer">
      <h3>{t("Practice for a published role")}</h3>
      <p lang={title.lang}>
        {title.title} · {job.company}
      </p>
      <fieldset disabled={disabled}>
        <legend>{t("Choose the requirements to include in your interview setup.")}</legend>
        <ul>
          {job.requirements.map((requirement, i) => (
            <li key={i}>
              <label>
                <input
                  type="checkbox"
                  checked={selected.includes(i)}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked;
                    setSelected((current) =>
                      checked ? [...current, i] : current.filter((index) => index !== i),
                    );
                  }}
                />
                <span>
                  {priorities[requirement.priority]} · <span lang="en">{requirement.text}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        {context.length > interviewRoleContextLimit && (
          <p className="notice" role="status">
            {t("Select fewer requirements to fit the interview context.")}
          </p>
        )}
        <button
          className="button secondary"
          disabled={!selected.length || context.length > interviewRoleContextLimit}
          onClick={() => onApply(context)}
        >
          {t("Use selected requirements")}
        </button>
      </fieldset>
    </section>
  );
}
