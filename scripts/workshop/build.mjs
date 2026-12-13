import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { getCareerPath, careerPathIds } from "../../src/modules/jobs/specializations.ts";
import { briefs } from "../../src/lib/lab-briefs.ts";
import { roleLabs } from "../../src/modules/learning/role-labs.ts";
import { quiz } from "../../src/components/career/lab-questions.ts";
import { trialPrompts } from "../../src/components/career/trial-prompts.ts";
import { zhTW as zh } from "../../src/lib/messages/zh-TW/index.ts";
import { ja } from "../../src/lib/messages/ja/index.ts";
import { labLibraryHref } from "../../src/modules/learning/lab-quiz.ts";
import { firstCourse, roleCourseHref } from "../../src/modules/learning/role-finder.ts";
import qr from "qrcode-generator";
import assert from "node:assert/strict";
const folder = "public/portfolio-labs/workshop";
const check = process.argv.includes("--check");
if (!check) mkdirSync(folder, { recursive: true });
const read = (name) =>
  readFileSync(new URL(name, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const safe = (s) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const copy = JSON.parse(read("labels.json"));
const root = "https://rolefoundry.vercel.app";
for (const [locale, w] of Object.entries(copy)) {
  const t = (s) => safe(({ ja, "zh-TW": zh }[locale] ?? {})[s] ?? s);
  const cases = [],
    menu = [];
  const file = locale.toLowerCase() + ".html";
  const script =
    "const labels=" + JSON.stringify(w).replaceAll("<", "\\u003c") + ";\n" + read("presenter.js");
  const hash = createHash("sha256").update(script).digest("base64");
  for (const id of careerPathIds) {
    const { question, choices, answer, reason } = quiz[id];
    const title = t(briefs[id].title),
      career = t(getCareerPath(id).title);
    const [headers, ...rows] = roleLabs[id].csv.split("\n").map((line) => line.split(","));
    const url = root + labLibraryHref(locale, id);
    const course = new URL(roleCourseHref(id));
    course.searchParams.set("utm_campaign", "portfolio_workshop");
    course.searchParams.set("utm_content", id);
    const code = qr(0, "M");
    code.addData(url);
    code.make();
    const image = code.createDataURL(6);
    const option = (choice) => t(choice === "A" || choice === "B" ? "Version " + choice : choice);
    const letter = "ABC"[answer];
    menu.push(
      '<option value="' + cases.length + '">' + (cases.length + 1) + " · " + title + "</option>",
    );
    cases.push(`<section ${cases.length ? "hidden" : ""} id="${id}">
  <div class="topic"><b class="sheet">RoleFoundry · ${String(cases.length + 1).padStart(2, "0")} / 10</b><span>${career}</span><span>${w.fictional}</span></div>
  <div class="grid">
   <article><h1 tabindex="-1">${t(question)}</h1>
    <div tabindex="0" role="region" aria-label="${title}" class="table">
    <table lang="en"><thead><tr>${headers.map((h) => '<th scope="col">' + safe(h).replaceAll("_", "_<wbr>") + "</th>").join("")}</tr></thead>
    <tbody>${rows.map((row) => "<tr>" + row.map((c) => "<td>" + safe(c) + "</td>").join("") + "</tr>").join("")}</tbody></table></div>
    <p class="instruction">${w.prompt}</p><ol>${choices.map((c, i) => "<li><b>" + "ABC"[i] + "</b>" + option(c) + "</li>").join("")}</ol>
    <div class="sheet notes">${w.notes}<div></div><div></div></div>
    <div class="reason" hidden><strong>${w.answer} · ${letter}</strong><p>${t(reason)}</p><strong>${w.follow}</strong><p>${t(trialPrompts[id].interview)}</p>
    <a class="course" href="${safe(course.href)}" target="_blank" rel="noopener noreferrer">${w.learn}<br><span lang="en">${safe(firstCourse[id].title)} ↗</span></a></div>
   </article>
   <aside><a class="scan" href="${url}" target="_blank" rel="noopener noreferrer"><img src="${image}" alt="" width="216" height="216">${w.tryCase} ↗</a>
    <p>${w.scan}</p><p>${w.caseStudy}</p>
   </aside>
  </div>
 </section>`);
  }
  assert.equal(cases.length, 10);
  const html = `<!doctype html><html lang="${locale}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>RoleFoundry · ${w.title}</title>
 <meta name="robots" content="noindex,follow">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'sha256-${hash}'; base-uri 'none'; form-action 'none'">
 <style>${read("handout.css")}</style><body><main>
 <header><div><span class="brand">RoleFoundry</span> · ${w.title}</div>
 <div class="clock"><output aria-live="off">02:00</output><button id="play">${w.start}</button><button id="reset">${w.reset}</button></div></header>
 <div class="bar"><select id="case" aria-label="${w.pick}">${menu.join("")}</select>
 <div class="tools"><a id="save" href="./${file}" download="rolefoundry-workshop-${file}">${w.download}</a><button id="print">${w.print}</button></div></div>
 <div id="slides">${cases.join("\n")}</div>
 <footer><button id="prev" disabled>← ${w.previous}</button><button class="primary" id="show" aria-expanded="false">${w.reveal}</button><button id="next">${w.next} →</button></footer>
 </main><script>${script}</script></body></html>\n`;
  const path = folder + "/" + file;
  if (check) {
    if (readFileSync(path, "utf8").replaceAll("\r\n", "\n") !== html)
      throw Error("Workshop is stale. Run npm run workshop:build for " + file);
  } else writeFileSync(path, html);
  console.log(file, cases.length, "workshop cases");
}
