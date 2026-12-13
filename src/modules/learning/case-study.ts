import type { Locale } from "../../lib/i18n";
import type { CareerPathId } from "../jobs/specializations";
import { labLibraryHref } from "./lab-quiz";
import { firstCourse, roleCourseHref } from "./role-finder";
import { labTrial } from "./lab-trials";

export type StudyNotes = [string, string, string];
export type StudyDrafts = Partial<Record<CareerPathId, Partial<Record<0 | 1, StudyNotes>>>>;
export type StudyLabels = {
  title: string;
  role: string;
  practice: string;
  setup: string;
  change: string;
  question: string;
  metrics: [string, string];
  original: string;
  result: string;
  headings: [string, string, string];
  tryCase: string;
  study: string;
};

// All free text, including line breaks, belongs in text nodes. Links are rebuilt from
// deployment configuration and a catalog ID, never from a note or the current URL.
function escape(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function caseStudyPage(
  id: CareerPathId,
  index: 0 | 1,
  locale: Locale,
  origin: string,
  labels: StudyLabels,
  notes: StudyNotes,
) {
  const site = new URL(origin);
  if (site.protocol !== "https:" || site.username || site.password)
    throw Error("Invalid public site");
  const replay = site.origin + labLibraryHref(locale, id);
  const course = new URL(roleCourseHref(id));
  course.searchParams.set("utm_campaign", "portfolio_case_study");
  course.searchParams.set("utm_content", id);
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const before = labTrial(id, "original");
  const after = labTrial(id, index === 0 ? "first" : "second");
  const title = escape(labels.title);
  const rows = labels.metrics
    .map(
      (metric, n) =>
        `<tr><th scope="row">${escape(metric)}</th><td>${number.format(before[n])}</td><td>${number.format(after[n])}</td></tr>`,
    )
    .join("");
  const sections = notes
    .map(
      (text, n) =>
        `<section><h2><span>0${n + 1}</span> ${escape(labels.headings[n])}</h2><p dir="auto">${escape(text.trim())}</p></section>`,
    )
    .join("");
  return `<!doctype html>
<html lang="${escape(locale)}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · ${escape(labels.practice)}</title>
<style>
*{box-sizing:border-box}
body{margin:0;color:#132939;background:#eef4f5;font:1rem/1.55 system-ui,sans-serif;overflow-wrap:anywhere}
main{margin:4vw auto;max-width:48rem;background:white;border-top:6px solid #087363;padding:clamp(1rem,5vw,3rem);box-shadow:0 12px 48px #0e364e10}
header,footer{display:flex;align-items:baseline;flex-wrap:wrap;gap:.5rem 1.25rem;justify-content:space-between;font-size:.88rem}
header,span,a{color:#075e56;font-weight:700}
h1{font-size:clamp(1.55rem,4vw,2.35rem);letter-spacing:-.03em;line-height:1.15;margin:.75em 0 .22em}
small{color:#42566a;font-size:.91rem}
p{margin:.4rem 0;white-space:pre-wrap}
table{width:100%;border-collapse:collapse;margin:1.1rem 0;font-variant-numeric:tabular-nums}
td,th{border-bottom:1px solid #d6e0e5;text-align:right;padding:.55rem .35rem}
th:first-child{text-align:left}td:last-child{color:#056257;font-weight:700}
thead{font-size:.85rem;background:#eff7f6}
section{margin:1.2rem 0;break-inside:avoid}
h2{font-size:1.05rem;margin:0}span{font-size:.82rem;margin-right:.4rem}
footer{border-top:1px solid #aec8cc;padding-top:1rem}
a{text-underline-offset:.18rem}
@media(max-width:440px){table{font-size:.86rem}thead{font-size:.75rem}}
@page{margin:16mm}
@media print{body{font-size:10pt;background:white}main{margin:0;max-width:none;padding:.8rem 0 0;box-shadow:none}h1{font-size:20pt}section{margin:.75rem 0}footer,table{break-inside:avoid}}
</style></head><body><main>
<header><b>RoleFoundry</b><div>${escape(labels.practice)}</div></header>
<h1>${title}</h1><small>${escape(labels.role)}</small>
<p>${escape(labels.setup)} <strong>${escape(labels.change)}</strong></p>
<table><thead><tr><td></td><th scope="col">${escape(labels.original)}</th><th scope="col">${escape(labels.result)}</th></tr></thead><tbody>${rows}</tbody></table>
<p><strong>${escape(labels.question)}</strong></p>
${sections}
<footer><a href="${escape(replay)}" rel="noreferrer noopener">${escape(labels.tryCase)} ↗</a>
<a href="${escape(course.href)}" rel="noreferrer noopener">${escape(labels.study)}<br><b lang="en">${escape(firstCourse[id].title)}</b> ↗</a></footer>
</main></body></html>`;
}
