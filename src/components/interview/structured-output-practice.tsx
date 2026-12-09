import { useId, useState } from "react";
import { msg, useI18n } from "@/lib/i18n";
import { downloadFile } from "@/lib/download-file";
import {
  checkStructuredOutput,
  structuredOutputPracticeCases,
} from "@/modules/learning/structured-output-practice";

const caseLabels = [
  msg("Valid ticket"),
  msg("Missing urgency"),
  msg("Urgency sent as text"),
  msg("Unknown queue"),
  msg("Unexpected action field"),
  msg("Malformed JSON"),
] as const;

const issueLabels = {
  json: msg("Correct the JSON syntax before validating."),
  object: msg("The payload must be one JSON object."),
  ticket_id: msg("ticket_id must contain T- followed by three digits."),
  queue: msg("queue must be billing or technical."),
  urgent: msg("urgent must be a Boolean value."),
  extra: msg("The object contains fields outside the ticket schema."),
};

const baselineResults = structuredOutputPracticeCases.map(checkStructuredOutput);

export function StructuredOutputPractice({ heading: Heading }: { heading: "h3" | "h4" }) {
  const { t, fmt } = useI18n();
  const id = useId();
  const [selected, setSelected] = useState(0);
  const [payload, setPayload] = useState<string>(structuredOutputPracticeCases[0]);
  const [result, setResult] = useState<ReturnType<typeof checkStructuredOutput> | null>(null);
  const [compared, setCompared] = useState(false);

  const parseLabel = (parsed: boolean) => t(parsed ? msg("JSON parsed") : msg("JSON rejected"));
  const routingLabel = (accepted: boolean) =>
    t(accepted ? msg("Eligible for routing") : msg("Hold for human review"));
  const totals = t("{parsed} of {total} parsed as JSON. {accepted} passed strict validation.", {
    parsed: fmt.number(baselineResults.filter((item) => item.parsed).length),
    accepted: fmt.number(baselineResults.filter((item) => item.accepted).length),
    total: fmt.number(baselineResults.length),
  });

  function downloadResults() {
    const lines = [
      t("Compare JSON parsing and strict validation"),
      totals,
      "",
      ...baselineResults.map(
        (item, i) =>
          `${t(caseLabels[i])} · ${parseLabel(item.parsed)} · ${routingLabel(item.accepted)}`,
      ),
      ...(result
        ? [
            "",
            t("Last check"),
            parseLabel(result.parsed),
            routingLabel(result.accepted),
            ...result.issues.map((issue) => t(issueLabels[issue])),
          ]
        : []),
    ];
    downloadFile(
      "rolefoundry-structured-output-results.txt",
      lines.join("\n"),
      "text/plain;charset=utf-8",
    );
  }

  return (
    <section className="warmup-output-practice" aria-labelledby={`${id}-title`}>
      <Heading id={`${id}-title`}>{t("Compare JSON parsing and strict validation")}</Heading>
      <p>{t("Use fictional support tickets to see which replies pass the routing schema.")}</p>
      <label htmlFor={`${id}-scenario`}>{t("Sample ticket")}</label>
      <select
        id={`${id}-scenario`}
        value={selected}
        onChange={(event) => {
          const value = Number(event.target.value);
          setSelected(value);
          setPayload(structuredOutputPracticeCases[value]);
          setResult(null);
        }}
      >
        {caseLabels.map((label, i) => (
          <option key={label} value={i}>
            {t(label)}
          </option>
        ))}
      </select>
      <label htmlFor={`${id}-payload`}>{t("Synthetic JSON payload")}</label>
      <textarea
        id={`${id}-payload`}
        value={payload}
        rows={5}
        maxLength={800}
        spellCheck={false}
        onChange={(event) => {
          setPayload(event.target.value);
          setResult(null);
        }}
      />
      <div className="interview-actions">
        <button
          className="button secondary"
          type="button"
          onClick={() => setResult(checkStructuredOutput(payload))}
        >
          {t("Check this payload")}
        </button>
        <button className="button secondary" type="button" onClick={() => setCompared(true)}>
          {t("Compare all six examples")}
        </button>
        {compared && (
          <button className="button secondary" type="button" onClick={downloadResults}>
            {t("Download comparison results (TXT)")}
          </button>
        )}
      </div>
      <div role="status">
        {result && (
          <>
            <p>
              <strong>
                {parseLabel(result.parsed)} · {routingLabel(result.accepted)}
              </strong>
            </p>
            {!!result.issues.length && (
              <ul>
                {result.issues.map((issue) => (
                  <li key={issue}>{t(issueLabels[issue])}</li>
                ))}
              </ul>
            )}
          </>
        )}
        {compared && <p>{totals}</p>}
      </div>
      {compared && (
        <ul>
          {baselineResults.map((item, i) => (
            <li key={caseLabels[i]}>
              {t(caseLabels[i])} · {parseLabel(item.parsed)} · {routingLabel(item.accepted)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
