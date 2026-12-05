"use client";

import { useId } from "react";

/** Published source text beside its reviewed translation. */
export function TranslationField({
  source,
  label,
  value,
  maxLength,
  lang = "zh-Hant",
  multiline = false,
  onChange,
}: {
  source: string;
  label: string;
  value: string;
  maxLength: number;
  lang?: string;
  multiline?: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const shared = {
    id,
    className: "text-input",
    lang,
    maxLength,
    value,
  };
  return (
    <div className="job-translation-pair">
      <p className="source" lang="en">
        {source}
      </p>
      <div>
        <label htmlFor={id}>{label}</label>
        {multiline ? (
          <textarea {...shared} rows={4} onChange={(event) => onChange(event.target.value)} />
        ) : (
          <input {...shared} onChange={(event) => onChange(event.target.value)} />
        )}
      </div>
    </div>
  );
}
