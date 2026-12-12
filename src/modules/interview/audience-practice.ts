export type AudienceNotes = { manager: string; peer: string };

function figures(text: string) {
  // Match literal figures, not meanings. Keep signs, decimals and percent markers.
  return (
    text
      .normalize("NFKC")
      .replaceAll("−", "-")
      .match(/[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?%?/g) ?? []
  );
}

export function additionalFigures(source: string, version: string) {
  const reference = new Set(figures(source));
  return [...new Set(figures(version))].filter((value) => !reference.has(value));
}
