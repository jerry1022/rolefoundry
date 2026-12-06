import "server-only";
import { buffer } from "node:stream/consumers";
import type { Readable } from "node:stream";
import { ZipFile } from "yazl";
import type { ConfirmedResume } from "../model";
import { resumeRenderSections } from "../rules";

const word = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const officeRelationships = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageRelationships = "http://schemas.openxmlformats.org/package/2006/relationships";
const wordPart = "application/vnd.openxmlformats-officedocument.wordprocessingml";
const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

function escapeXml(text: string) {
  return text
    .replace(/[\ufffe\uffff]/g, "\ufffd")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function paragraph(text: string, heading = false, link?: { id: string; url: string }) {
  const runs = (link ? text.slice(0, -link.url.length) : text)
    .split(/(\r\n|\r|\n|\t)/)
    .map((part, index) => {
      if (index % 2) return part === "\t" ? "<w:tab/>" : "<w:br/>";
      return `<w:t xml:space="preserve">${escapeXml(part)}</w:t>`;
    })
    .join("");
  const style = heading ? '<w:pPr><w:pStyle w:val="Heading1"/></w:pPr>' : "";
  const hyperlink = link
    ? `<w:hyperlink r:id="${link.id}"><w:r><w:rPr><w:color w:val="214F42"/><w:u w:val="single"/></w:rPr><w:t>${escapeXml(link.url)}</w:t></w:r></w:hyperlink>`
    : "";
  return `<w:p>${style}<w:r>${runs}</w:r>${hyperlink}</w:p>`;
}

const styles = `<w:styles xmlns:w="${word}">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:pPr><w:widowControl/><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Noto Sans CJK TC"/>
      <w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>
    <w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="180" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr>
    <w:rPr><w:b/><w:sz w:val="30"/><w:szCs w:val="30"/></w:rPr>
  </w:style>
</w:styles>`;

export async function renderResumeDocx(content: ConfirmedResume, signal: AbortSignal) {
  signal.throwIfAborted();
  const links: string[] = [];
  const body = resumeRenderSections(content)
    .flatMap(({ heading, statements, projectLinks }) => [
      paragraph(heading, true),
      ...statements.map((item, index) => {
        const url = projectLinks?.find((link) => link.statement === index)?.url;
        if (!url) return paragraph(item);
        const id = `rId${links.length + 2}`;
        links.push(
          `<Relationship Id="${id}" Type="${officeRelationships}/hyperlink" Target="${escapeXml(url)}" TargetMode="External"/>`,
        );
        return paragraph(item, false, { id, url });
      }),
    ])
    .join("");
  const parts = {
    "[Content_Types].xml": `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Default Extension="xml" ContentType="application/xml"/>
      <Override PartName="/word/document.xml" ContentType="${wordPart}.document.main+xml"/>
      <Override PartName="/word/styles.xml" ContentType="${wordPart}.styles+xml"/>
    </Types>`,
    "_rels/.rels": `<Relationships xmlns="${packageRelationships}">
      <Relationship Id="rId1" Type="${officeRelationships}/officeDocument" Target="word/document.xml"/>
    </Relationships>`,
    "word/_rels/document.xml.rels": `<Relationships xmlns="${packageRelationships}">
      <Relationship Id="rId1" Type="${officeRelationships}/styles" Target="styles.xml"/>
      ${links.join("")}
    </Relationships>`,
    "word/document.xml": `<w:document xmlns:w="${word}" xmlns:r="${officeRelationships}"><w:body>${body}
      <w:sectPr><w:pgSz w:w="12240" w:h="15840"/>
        <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/>
      </w:sectPr></w:body></w:document>`,
    "word/styles.xml": styles,
  };
  const zip = new ZipFile();
  const stream = zip.outputStream as Readable;
  const output = buffer(stream);
  const abort = () => stream.destroy(signal.reason);
  const failed = (error: Error) => stream.destroy(error);
  signal.addEventListener("abort", abort, { once: true });
  zip.on("error", failed);
  try {
    for (const [name, part] of Object.entries(parts)) zip.addBuffer(Buffer.from(xml + part), name);
    zip.end();
    return await output;
  } finally {
    signal.removeEventListener("abort", abort);
    zip.off("error", failed);
  }
}
