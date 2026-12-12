/**
 * Interpret a user-confirmed wall time in the posting's time zone, independently
 * of the browser. Round-trip the offsets on both sides of a possible transition.
 * A skipped time has no match and a repeated time has two. Neither is safe to guess.
 */
export function deadlineInstant(input: string, timeZone: string): string | null {
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input) ||
    !timeZone ||
    input < "2000-01-01T00:00" ||
    input > "2100-12-31T23:59"
  )
    return null;
  const wall = Date.parse(input + ":00Z");
  if (!Number.isFinite(wall) || new Date(wall).toISOString().slice(0, 16) !== input) return null;
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      calendar: "iso8601",
      numberingSystem: "latn",
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return null;
  }
  function clock(instant: number) {
    const parts = Object.fromEntries(
      format.formatToParts(instant).map(({ type, value }) => [type, Number(value)]),
    );
    return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  }
  const candidates = new Set<number>();
  const day = 86_400_000;
  for (const probe of [wall - day, wall, wall + day]) {
    const offset = clock(probe) - probe;
    const candidate = wall - offset;
    if (clock(candidate) === wall) candidates.add(candidate);
  }
  return candidates.size === 1 ? new Date([...candidates][0]).toISOString() : null;
}
