export const dailyTimeOptions = [15, 30, 60] as const;
export type DailyMinutes = (typeof dailyTimeOptions)[number];
export const dailyActionsId = "daily-actions";

export function parseDailyMinutes(value: string) {
  return dailyTimeOptions.find((minutes) => String(minutes) === value);
}

export function dailyMinutesFromSearch(
  params: URLSearchParams,
  key: "dailyMinutes" | "returnDailyMinutes" = "dailyMinutes",
) {
  const matches = params.getAll(key);
  return matches.length === 1 ? parseDailyMinutes(matches[0]) : undefined;
}

export function careerDailyHref(minutes: DailyMinutes) {
  return `/workspace/?dailyMinutes=${minutes}#${dailyActionsId}`;
}
