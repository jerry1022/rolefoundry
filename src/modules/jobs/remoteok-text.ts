// Some Remote OK fields contain UTF-8 bytes represented as Latin-1 characters
// inside otherwise valid Unicode. Decode only complete candidate sequences,
// never a whole document, source URL, notice or translated field.
const sequences =
  /(?:[\u00c2-\u00df][\u0080-\u00bf]|[\u00e0-\u00ef][\u0080-\u00bf]{2}|[\u00f0-\u00f4][\u0080-\u00bf]{3})+/gu;
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
export function remoteOkText(value: string): string {
  const hasControlBytes = /[\u0080-\u009f]/u.test(value);
  return value.replace(sequences, (run) => {
    // Keep ambiguous isolated Latin letters and symbols as written.
    const likelyEncoded = /[\u0080-\u009f]|[ÂÃ][\u00a0-\u00bf]/u.test(run);
    if (!likelyEncoded && !(hasControlBytes && run.length >= 4)) return run;
    try {
      const decoded = utf8.decode(Uint8Array.from(run, (c) => c.charCodeAt(0)));
      return /[\u0080-\u009f\u200e-\u200f\u202a-\u202e\u2066-\u2069\ufeff\ufffd]/u.test(decoded)
        ? run
        : decoded;
    } catch {
      return run;
    }
  });
}

export function isRemoteOkListing(sources: readonly { url: string }[]) {
  return (
    sources.length > 0 &&
    sources.every((source) => source.url.startsWith("https://remoteok.com/remote-jobs/"))
  );
}

// Previously published text has already been whitespace-normalized, turning
// a misread non-breaking space after a sentence into a stray Â and a space.
export function remoteOkDisplay(value: string) {
  const text = remoteOkText(value).replace(/([.!?,:;])Â(?= )/gu, "$1");
  if (text === value) return value;
  const repaired = text.replace(/[ \u00a0\u202f]+/gu, " ").trim();
  return repaired || value;
}
