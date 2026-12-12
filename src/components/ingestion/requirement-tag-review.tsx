"use client";

import { useMemo, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { addReviewedTag, requirementTagReview } from "@/modules/ingestion/requirement-tags";
import { createSkillClient } from "@/modules/skills/adapters/http-client";
import { localizedSkillName, type SkillDictionary } from "@/modules/skills/model";

const client = createSkillClient();

export function RequirementTagReview({
  requirements,
  onChange,
}: {
  requirements: unknown;
  onChange: (next: unknown) => void;
}) {
  const { t, locale } = useI18n();
  const [dictionary, setDictionary] = useState<SkillDictionary | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [undo, setUndo] = useState<{ before: unknown; after: unknown; label: string } | null>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const summary = useRef<HTMLElement>(null);
  const review = useMemo(() => dictionary && requirementTagReview(dictionary), [dictionary]);
  const rows = useMemo(() => review?.(requirements) ?? [], [review, requirements]);
  const labels = useMemo(
    () => new Map(dictionary?.skills.map((skill) => [skill.id, localizedSkillName(skill, locale)])),
    [dictionary, locale],
  );
  const mandatory = rows.filter((row) => !row.invalid && row.priority === "mandatory");
  const tagged = mandatory.filter((row) => !row.invalid && row.known.length > 0);
  const attention = rows.filter(
    (row) => row.invalid || row.invalidIds.length || !row.known.length || row.suggestions.length,
  );
  async function load() {
    if (loading || dictionary) return;
    setLoading(true);
    setFailed(false);
    try {
      // Only load the public dictionary. The unpublished proposal stays in the editor.
      setDictionary(await client.get());
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }
  if (!Array.isArray(requirements) || !requirements.length) return null;
  return (
    <details
      onToggle={(event) => {
        if (event.currentTarget.open && !failed) void load();
      }}
    >
      <summary ref={summary}>{t("Review skill tags for job matching")}</summary>
      <p className="muted">
        {t(
          "Only required tags count toward a shortlist. Check the original wording before adding a tag, especially if a skill is optional or explicitly excluded. Changes stay in this draft.",
        )}
      </p>
      {loading && <p role="status">{t("Loading…")}</p>}
      {failed && (
        <button className="text-link" type="button" onClick={() => void load()}>
          {t("Skill dictionary unavailable. Retry")}
        </button>
      )}
      {dictionary && (
        <>
          <p role="status">
            {t("Required items with recognized skill tags · {count} of {total}", {
              count: tagged.length,
              total: mandatory.length,
            })}
          </p>
          {undo && undo.after === requirements && (
            <button
              type="button"
              ref={undoButton}
              className="button secondary"
              onClick={() => {
                onChange(undo.before);
                setUndo(null);
                summary.current?.focus();
              }}
            >
              {t("Undo adding {skill}", { skill: labels.get(undo.label) ?? undo.label })}
            </button>
          )}
          {attention.length === 0 ? (
            <p>
              {t("No additional skill terms detected. Check the full posting before publishing.")}
            </p>
          ) : (
            <ul>
              {attention.map((row) => (
                <li key={row.index}>
                  {row.invalid ? (
                    <p>
                      {t("Check the wording, priority and skill IDs in requirement {n}.", {
                        n: row.index + 1,
                      })}
                    </p>
                  ) : (
                    <>
                      <strong>
                        {t("Requirement {n}", { n: row.index + 1 })} ·{" "}
                        {row.priority === "mandatory" ? t("Mandatory") : t("Preferred")}
                      </strong>
                      <p>{row.text}</p>
                      {!!row.invalidIds.length && (
                        <p>
                          {t("Check inactive or unknown skill IDs · {ids}", {
                            ids: row.invalidIds.join(", "),
                          })}
                        </p>
                      )}
                      {!row.known.length && (
                        <p className="muted">{t("No recognized tags on this item.")}</p>
                      )}
                      <div className="button-row">
                        {row.suggestions.map((id) => (
                          <button
                            className="button secondary"
                            key={id}
                            type="button"
                            onClick={() => {
                              const next = addReviewedTag(requirements, row.index, id);
                              if (!next) return;
                              setUndo({ before: requirements, after: next, label: id });
                              onChange(next);
                              requestAnimationFrame(() => undoButton.current?.focus());
                            }}
                          >
                            {t("Add {skill} to requirement {n}", {
                              skill: labels.get(id) ?? id,
                              n: row.index + 1,
                            })}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </details>
  );
}
