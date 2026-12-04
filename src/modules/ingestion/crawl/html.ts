/** A flat, bounded view of job-description markup. No DOM, scripts or styles are evaluated. */
export interface TextBlock {
  kind: "heading" | "item" | "text";
  text: string;
}

const maxMarkupChars = 200_000;
const named: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  bull: "•",
  middot: "·",
};

export function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z]{2,8});/gi, (match, entity: string) => {
    if (entity[0] !== "#") return named[entity.toLowerCase()] ?? match;
    const code =
      entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
      ? String.fromCodePoint(code)
      : match;
  });
}

export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Plain-text descriptions become paragraphs so all adapters share one block parser. */
export function plainTextToHtml(value: string): string {
  return value
    .split(/\n{1,}/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join("");
}

const H = "\u0001H ",
  L = "\u0001L ";
const bullet = /^[•·▪●◦*\-–]\s+/;

export function htmlBlocks(input: string): TextBlock[] {
  let html = input.slice(0, maxMarkupChars);
  // Some providers HTML-escape the whole description once more.
  if (!/<[a-z!/]/i.test(html) && /&lt;[a-z/]/i.test(html)) html = decodeEntities(html);
  html = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, " ")
    // Providers often wrap each list item in a paragraph: <li><p>text</p></li>.
    .replace(/<li\b[^>]*>\s*<p\b[^>]*>/gi, "<li>")
    .replace(/<\/p\s*>\s*<\/li\s*>/gi, "</li>")
    // Some feeds use standalone bold lines with breaks inside or after the
    // emphasis tag. A block boundary keeps inline emphasis in ordinary prose.
    .replace(
      /(^|<br\b[^>]*>|<\/(?:p|div|ul|ol|li|section|article)\s*>)\s*<(strong|b)\b[^>]*>([^<]{1,90}?)(?:<br\b[^>]*>\s*)+<\/\2\s*>/gi,
      (_m, boundary: string, _tag: string, text: string) => `${boundary}\n${H}${text}\n`,
    )
    .replace(
      /(^|<br\b[^>]*>|<\/(?:p|div|ul|ol|li|section|article)\s*>)\s*<(strong|b)\b[^>]*>([^<]{1,90}?)<\/\2\s*>\s*(?:<br\b[^>]*>\s*)+/gi,
      (_m, boundary: string, _tag: string, text: string) => `${boundary}\n${H}${text}\n`,
    )
    // A short paragraph that is entirely bold is used as a section heading.
    .replace(
      /<(p|div)\b[^>]*>\s*<(strong|b)\b[^>]*>([^<]{1,90})<\/\2\s*>\s*:?\s*<\/\1\s*>/gi,
      (_m, _p, _b, text: string) => `\n${H}${text}\n`,
    )
    .replace(/<h[1-6]\b[^>]*>/gi, `\n${H}`)
    .replace(/<\/h[1-6]\s*>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, `\n${L}`)
    .replace(/<(br|hr)\b[^>]*>/gi, "\n")
    .replace(
      /<\/?(p|div|ul|ol|li|section|article|table|tr|header|footer|blockquote)\b[^>]*>/gi,
      "\n",
    )
    .replace(/<[^>]*>/g, "");
  const blocks: TextBlock[] = [];
  for (const raw of decodeEntities(html).split("\n")) {
    const marker = raw.startsWith(H) ? "heading" : raw.startsWith(L) ? "item" : "text",
      body = (marker === "text" ? raw : raw.slice(3)).replace(/\s+/g, " ").trim();
    if (!body) continue;
    if (marker === "text" && bullet.test(body))
      blocks.push({ kind: "item", text: body.replace(bullet, "") });
    else blocks.push({ kind: marker, text: body.replace(/:$/, "").trim() || body });
  }
  return blocks;
}
