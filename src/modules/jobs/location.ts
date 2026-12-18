import aliases from "./location-aliases.json";
const normalize = (value: string) =>
  value.normalize("NFKC").replace(/\s+/g, " ").trim().toLocaleLowerCase("en");
const phrase = (value: string) =>
  normalize(value)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const groups = aliases.map((group) => group.map(phrase));
/** Known names are synonyms only. No city/country hierarchy, remote eligibility or geocoding. */
export function knownLocationMatches(location: string, preference: string): boolean | null {
  const key = phrase(preference);
  if (!key) return null;
  const group = groups.find((names) => names.includes(key));
  if (!group) return null;
  const haystack = ` ${phrase(location)} `;
  return group.some((name) => haystack.includes(` ${name} `));
}
/** Mirrors catalog_location_matches for public search and feed previews. */
export function catalogLocationMatches(location: string, preference: string) {
  if (!phrase(preference)) return false;
  return (
    knownLocationMatches(location, preference) ??
    location.toLowerCase().includes(preference.toLowerCase())
  );
}

/** Unknown names retain the radar's literal phrase boundaries, including punctuation. */
export function locationMatches(location: string, preference: string) {
  const known = knownLocationMatches(location, preference);
  if (known !== null) return known;
  const needle = normalize(preference).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!needle) return false;
  return new RegExp(`(?:^|[^\\p{L}\\p{N}])${needle}(?:$|[^\\p{L}\\p{N}])`, "u").test(
    normalize(location),
  );
}

const reviewRegions = [
  { city: "Taipei", country: "Taiwan" },
  { city: "Tokyo", country: "Japan" },
] as const;

/** Editorial checks for country search coverage in the regions we review. */
export function missingReviewCountries(location: string) {
  return reviewRegions
    .filter(
      ({ city, country }) => locationMatches(location, city) && !locationMatches(location, country),
    )
    .map(({ country }) => country);
}

/** Only compare names explicitly mentioned by both listings. */
export function shareLocationName(a: string | null, b: string | null) {
  if (!a || !b) return false;
  if (normalize(a) === normalize(b)) return true;
  const left = ` ${phrase(a)} `;
  const right = ` ${phrase(b)} `;
  return groups.some(
    (names) =>
      names.some((name) => left.includes(` ${name} `)) &&
      names.some((name) => right.includes(` ${name} `)),
  );
}
