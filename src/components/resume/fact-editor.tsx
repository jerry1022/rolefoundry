"use client";
import { useState, useEffect } from "react";
import { msg, useI18n } from "@/lib/i18n";
import { confirmedResumeSchema, resumeFactSchema, resumeLimits } from "@/modules/resume/model";
import type {
  ResumeDocument,
  ConfirmedResume,
  ResumeFact,
  ResumePortfolio,
} from "@/modules/resume/model";
import { localizedSkillName, type SkillDictionary } from "@/modules/skills/model";
const kindLabels: Record<ResumeFact["kind"], string> = {
  experience: msg("experience"),
  project: msg("project"),
  education: msg("education"),
  credential: msg("credential"),
  "skill-claim": msg("skill-claim"),
  contact: msg("contact"),
  other: msg("other"),
};
function initial(document: ResumeDocument): ConfirmedResume {
  if (document.currentVersion) return structuredClone(document.currentVersion.content);
  const facts = (document.draft?.blocks || []).map((block) => ({
    id: crypto.randomUUID(),
    text: block.text,
    kind: "other" as const,
    state: "unspecified" as const,
    skillIds: [],
    sourceBlockId: block.id,
  }));
  return {
    facts,
    sections: [
      {
        id: crypto.randomUUID(),
        heading: "Profile and experience",
        factIds: facts.map((fact) => fact.id),
      },
    ],
  };
}
export function ResumeFactEditor({
  document,
  busy,
  dictionary,
  onConfirm,
  incoming,
  loadPortfolio,
}: {
  document: ResumeDocument;
  busy: boolean;
  dictionary: SkillDictionary | null;
  onConfirm: (content: ConfirmedResume, revision: number) => Promise<ResumeDocument>;
  /** A reviewed wording suggestion to place into the draft (nonce makes repeats apply). */
  incoming?: { factId: string; text: string; nonce: number } | null;
  loadPortfolio?: (includeProjectLink: boolean) => Promise<ResumePortfolio>;
}) {
  const { t, fmt, locale } = useI18n();
  const [draft, setDraft] = useState(() => initial(document)),
    [base, setBase] = useState(document.revision),
    [saving, setSaving] = useState(false),
    [dirty, setDirty] = useState(false);
  const [loadingPortfolio, setLoadingPortfolio] = useState(false);
  const [portfolioError, setPortfolioError] = useState("");
  const [includeProjectLink, setIncludeProjectLink] = useState(false);
  const [portfolioFact, setPortfolioFact] = useState<string | null>(null);
  const projectAdded = draft.facts.some((fact) => fact.id === portfolioFact);
  const clean = {
      facts: draft.facts,
      sections: draft.sections.filter((section) => section.factIds.length),
    },
    valid = confirmedResumeSchema.safeParse(clean);
  const labels = new Map(
    (dictionary?.skills || []).map(
      (skill) => [skill.id, localizedSkillName(skill, locale)] as const,
    ),
  );
  // Apply an owner-chosen suggestion to the draft only; confirmation stays explicit.
  useEffect(() => {
    if (!incoming) return;
    setDraft((current) => ({
      ...current,
      facts: current.facts.map((fact) =>
        fact.id === incoming.factId ? { ...fact, text: incoming.text } : fact,
      ),
    }));
    setDirty(true);
  }, [incoming]);
  function change(value: ConfirmedResume) {
    setDraft(value);
    setDirty(true);
  }
  function update(id: string, patch: Partial<ResumeFact>) {
    change({
      ...draft,
      facts: draft.facts.map((fact) => (fact.id === id ? { ...fact, ...patch } : fact)),
    });
  }
  function add(projectText?: string) {
    if (draft.facts.length >= resumeLimits.facts) return;
    const fact: ResumeFact = {
      id: crypto.randomUUID(),
      text: projectText ?? "",
      kind: projectText ? "project" : "other",
      state: "unspecified",
      skillIds: [],
      sourceBlockId: null,
    };
    const fallback = { id: crypto.randomUUID(), heading: "Profile and experience", factIds: [] };
    setDraft((current) => {
      if (current.facts.length >= resumeLimits.facts) return current;
      const sections = current.sections.length ? current.sections : [fallback];
      return {
        ...current,
        facts: [...current.facts, fact],
        sections: sections.map((section, index) =>
          index === 0 ? { ...section, factIds: [...section.factIds, fact.id] } : section,
        ),
      };
    });
    setDirty(true);
    return fact.id;
  }
  async function addPortfolio() {
    if (!loadPortfolio || loadingPortfolio || projectAdded) return;
    setPortfolioError("");
    setLoadingPortfolio(true);
    try {
      const { label, context, url } = await loadPortfolio(includeProjectLink);
      if (includeProjectLink && !url) {
        setPortfolioError(msg("This portfolio reference has no available project URL."));
        return;
      }
      const text = [label, context, includeProjectLink ? url : undefined]
        .filter(Boolean)
        .join("\n");
      if (!resumeFactSchema.shape.text.safeParse(text).success) {
        setPortfolioError(
          msg(
            "The notes and link exceed one statement. Add the project first, then put the link in a separate statement.",
          ),
        );
        return;
      }
      const existing = draft.facts.find((fact) => fact.kind === "project" && fact.text === text);
      setPortfolioFact(existing?.id ?? add(text) ?? null);
    } catch {
      setPortfolioError(msg("The portfolio reference is unavailable."));
    } finally {
      setLoadingPortfolio(false);
    }
  }
  function remove(id: string) {
    change({
      ...draft,
      facts: draft.facts.filter((fact) => fact.id !== id),
      sections: draft.sections.map((section) => ({
        ...section,
        factIds: section.factIds.filter((factId) => factId !== id),
      })),
    });
  }
  function move(id: string, sectionId: string) {
    change({
      ...draft,
      sections: draft.sections.map((section) => ({
        ...section,
        factIds:
          section.id === sectionId
            ? [...section.factIds.filter((factId) => factId !== id), id]
            : section.factIds.filter((factId) => factId !== id),
      })),
    });
  }
  function split(fact: ResumeFact) {
    const parts: string[] = [];
    let remaining = fact.text;
    while (remaining.length > 4000) {
      let end = 4000;
      if (/[\uD800-\uDBFF]/.test(remaining[end - 1])) end--;
      const space = remaining.lastIndexOf(" ", end);
      if (space > 2000) end = space;
      parts.push(remaining.slice(0, end));
      remaining = remaining.slice(end).trimStart();
    }
    if (remaining) parts.push(remaining);
    if (draft.facts.length + parts.length - 1 > resumeLimits.facts) return;
    const facts = parts.map((text, index) => ({
      ...fact,
      id: index === 0 ? fact.id : crypto.randomUUID(),
      text,
    }));
    change({
      ...draft,
      facts: draft.facts.flatMap((item) => (item.id === fact.id ? facts : [item])),
      sections: draft.sections.map((section) => ({
        ...section,
        factIds: section.factIds.flatMap((id) =>
          id === fact.id ? facts.map((part) => part.id) : [id],
        ),
      })),
    });
  }
  async function submit() {
    if (!valid.success) return;
    setSaving(true);
    try {
      const saved = await onConfirm(valid.data, base);
      setDraft(structuredClone(saved.currentVersion!.content));
      setBase(saved.revision);
      setDirty(false);
    } catch {
      /* The parent shows the safe error; preserve this draft. */
    } finally {
      setSaving(false);
    }
  }
  let ordinal = 0;
  return (
    <section className="panel section-block">
      <h2>{t("Review and confirm the facts")}</h2>
      <p className="muted">
        {t(
          "Extracted text is a draft. Check each statement, completion state and linked skill. Confirmed links become unreviewed resume claims in your private skill profile; learning goals do not become ability evidence.",
        )}
      </p>
      {base !== document.revision && (
        <div className="notice" role="status">
          <p>
            {t(
              "A newer source version is available. Your unsaved edits are still here. Review it before confirming again.",
            )}
          </p>
          <button
            className="button secondary"
            disabled={busy || saving}
            onClick={() => {
              setDraft(initial(document));
              setBase(document.revision);
              setDirty(false);
            }}
          >
            {dirty ? t("Discard draft and load latest facts") : t("Load latest confirmed facts")}
          </button>
          {dirty && (
            <button
              type="button"
              className="button secondary"
              disabled={busy || saving}
              onClick={() => setBase(document.revision)}
            >
              {t("Keep this draft for review")}
            </button>
          )}
          {dirty && (
            <p className="fine-print">
              {t(
                "Keeping this draft allows a new confirmation against the latest revision. Review the current version before replacing its claims.",
              )}
            </p>
          )}
        </div>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <fieldset disabled={busy || saving || loadingPortfolio} className="resume-editor-fields">
          {loadPortfolio && (
            <div className="resume-edit-section">
              <p>
                {t(
                  "Add the portfolio project title and your notes as an editable resume statement.",
                )}
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={includeProjectLink}
                  disabled={projectAdded}
                  onChange={(event) => {
                    setIncludeProjectLink(event.target.checked);
                    setPortfolioError("");
                  }}
                />
                {t("Include the project URL")}
              </label>
              {includeProjectLink && (
                <p className="fine-print">
                  {t("The URL can appear in exported resumes. Check that it is safe to share.")}
                </p>
              )}
              <button
                type="button"
                className="button secondary"
                disabled={projectAdded || draft.facts.length >= resumeLimits.facts}
                onClick={() => void addPortfolio()}
              >
                {t("Add portfolio project to draft")}
              </button>
              {projectAdded && <p role="status">{t("The portfolio project is in your draft.")}</p>}
              {portfolioError && <p role="alert">{t(portfolioError)}</p>}
            </div>
          )}
          {draft.sections.map((section) => (
            <section className="resume-edit-section" key={section.id}>
              <label>
                {t("Section heading")}
                <input
                  aria-label={t("Resume section heading")}
                  className="text-input"
                  maxLength={120}
                  value={section.heading}
                  onChange={(event) =>
                    change({
                      ...draft,
                      sections: draft.sections.map((item) =>
                        item.id === section.id ? { ...item, heading: event.target.value } : item,
                      ),
                    })
                  }
                />
              </label>
              {!section.factIds.length && (
                <p className="muted">
                  {t(
                    "Move a statement here to use this section. Empty sections are omitted when confirming.",
                  )}
                </p>
              )}
              {section.factIds.map((factId) => {
                const fact = draft.facts.find((item) => item.id === factId)!;
                const number = ++ordinal,
                  block = document.draft?.blocks.find((item) => item.id === fact.sourceBlockId);
                return (
                  <article className="resume-fact-card" key={fact.id}>
                    <p className="mini-label">
                      {t("Statement {number}", { number })} ·{" "}
                      {block
                        ? block.source.page
                          ? t("Extracted page {page}", { page: block.source.page })
                          : t("Extracted text")
                        : t("Owner-added statement")}
                    </p>
                    <label>
                      {t("Statement text")}
                      <textarea
                        aria-label={t("Statement {number}", { number })}
                        className="text-input resume-statement"
                        value={fact.text}
                        onChange={(event) => update(fact.id, { text: event.target.value })}
                      />
                    </label>
                    <p className="fine-print">
                      {t("{count} / {max} characters", {
                        count: fact.text.length,
                        max: fmt.number(4000),
                      })}
                    </p>
                    {fact.text.length > 4000 && (
                      <div className="notice">
                        <p>
                          {t(
                            "This statement is too long. Split it without dropping its text, or edit it before confirming.",
                          )}
                        </p>
                        <button
                          type="button"
                          className="button secondary"
                          onClick={() => split(fact)}
                        >
                          {t("Split long statement")}
                        </button>
                      </div>
                    )}
                    <div className="resume-field-grid">
                      <label>
                        {t("Statement type")}
                        <select
                          aria-label={t("Statement type {number}", { number })}
                          className="text-input"
                          value={fact.kind}
                          onChange={(event) =>
                            update(fact.id, { kind: event.target.value as ResumeFact["kind"] })
                          }
                        >
                          {Object.entries(kindLabels).map(([value, label]) => (
                            <option key={value} value={value}>
                              {t(label)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        {t("Completion state")}
                        <select
                          aria-label={t("Completion state {number}", { number })}
                          className="text-input"
                          value={fact.state}
                          onChange={(event) =>
                            update(fact.id, { state: event.target.value as ResumeFact["state"] })
                          }
                        >
                          <option value="unspecified">{t("Unspecified")}</option>
                          <option value="completed">{t("Completed")}</option>
                          <option value="in-progress">{t("In progress")}</option>
                          <option value="learning">{t("Learning goal")}</option>
                        </select>
                      </label>
                      <label>
                        {t("Section")}
                        <select
                          aria-label={t("Section for statement {number}", { number })}
                          className="text-input"
                          value={section.id}
                          onChange={(event) => move(fact.id, event.target.value)}
                        >
                          {draft.sections.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.heading || t("Untitled section")}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        {t("Linked skills (up to 20)")}
                        <select
                          multiple
                          aria-label={t("Linked skills {number}", { number })}
                          className="text-input resume-skill-select"
                          value={fact.skillIds}
                          onChange={(event) =>
                            update(fact.id, {
                              skillIds: Array.from(
                                event.target.selectedOptions,
                                (option) => option.value,
                              ),
                            })
                          }
                        >
                          {[
                            ...new Set([
                              ...(dictionary?.skills
                                .filter((skill) => skill.status === "active")
                                .map((skill) => skill.id) || []),
                              ...fact.skillIds,
                            ]),
                          ].map((id) => (
                            <option key={id} value={id}>
                              {labels.get(id) || id}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    {block && (
                      <details>
                        <summary>{t("Review the extracted source")}</summary>
                        <p className="resume-preserve-text">{block.text}</p>
                      </details>
                    )}
                    <button type="button" className="text-link" onClick={() => remove(fact.id)}>
                      {t("Remove statement")}
                    </button>
                  </article>
                );
              })}
            </section>
          ))}
          <div className="resume-actions">
            <button
              type="button"
              className="button secondary"
              disabled={draft.facts.length >= resumeLimits.facts}
              onClick={() => add()}
            >
              {t("Add a statement")}
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={draft.sections.length >= resumeLimits.sections}
              onClick={() =>
                change({
                  ...draft,
                  sections: [
                    ...draft.sections,
                    { id: crypto.randomUUID(), heading: "New section", factIds: [] },
                  ],
                })
              }
            >
              {t("Add a section")}
            </button>
          </div>
          <p className="fine-print">
            {t(
              "Removing a linked statement or changing it to a learning goal removes its profile claim and can invalidate reports based on it. Your confirmation creates a new version; it never edits an older one.",
            )}
          </p>
          {!valid.success && (
            <p role="status">
              {t(
                "Review empty or oversized statements, section names and skill counts before confirming.",
              )}
            </p>
          )}
          <button
            className="button primary"
            disabled={!valid.success || busy || saving || base !== document.revision}
          >
            {saving ? t("Confirming facts…") : t("Confirm facts and linked claims")}
          </button>
          {dirty && (
            <p className="fine-print">
              {t("Unsaved edits stay in this tab until you confirm or leave.")}
            </p>
          )}
        </fieldset>
      </form>
    </section>
  );
}
