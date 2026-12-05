import { z } from "zod";
import { packetChecks } from "./model";
import { projectMilestones } from "./projects";
export const dailySnapshotSchema = z.object({
  ownerId: z.uuid(),
  weeklyHours: z.number().int().min(0).max(80),
  packets: z
    .array(
      z.object({
        id: z.uuid(),
        title: z.string(),
        company: z.string(),
        checked: z.array(z.enum(packetChecks)),
        updatedAt: z.string(),
      }),
    )
    .max(50),
  projects: z
    .array(
      z.object({
        id: z.uuid(),
        title: z.string(),
        completed: z.array(z.enum(projectMilestones)),
        createdAt: z.string(),
      }),
    )
    .max(50),
  feedback: z
    .array(
      z.object({
        id: z.uuid(),
        title: z.string(),
        reviewed: z.boolean(),
        hasNextAnswer: z.boolean(),
        createdAt: z.string(),
      }),
    )
    .max(50),
  radar: z.object({
    hasPreferences: z.boolean(),
    hasSavedSearches: z.boolean().optional(),
    lastReviewedAt: z.string().nullable(),
  }),
});
export const savedRadarSearchHref = "/radar/#saved-radar-searches";
export type DailySnapshot = z.infer<typeof dailySnapshotSchema>;
export type DailyKind =
  | "packet-source"
  | "packet-evidence"
  | "packet-letter"
  | "packet-destination"
  | "project-baseline"
  | "project-evaluation"
  | "project-readme"
  | "feedback-review"
  | "feedback-draft"
  | "radar-setup"
  | "radar-review"
  | "radar-saved-searches";
export type DailySuggestion = {
  key: string;
  kind: DailyKind;
  detail: string;
  href: string;
  minutes: number;
  priority: number;
  order: number;
};
/** Suggest a small next step from stored progress, never an inferred employer deadline or outcome. */
export function dailySuggestions(snapshot: DailySnapshot, now: number): DailySuggestion[] {
  const suggestions: DailySuggestion[] = [];
  for (const f of snapshot.feedback) {
    const kind = !f.reviewed ? "feedback-review" : !f.hasNextAnswer ? "feedback-draft" : null;
    if (kind)
      suggestions.push({
        key: `feedback:${f.id}`,
        kind,
        detail: f.title,
        href: `/feedback/?record=${f.id}`,
        minutes: 15,
        priority: 10,
        order: Date.parse(f.createdAt),
      });
  }
  for (const p of snapshot.packets) {
    const missing = packetChecks.find((c) => !p.checked.includes(c));
    if (missing)
      suggestions.push({
        key: `packet:${p.id}`,
        kind: `packet-${missing}`,
        detail: [p.company, p.title].filter(Boolean).join(" · "),
        href: `/prepare/?record=${p.id}`,
        minutes: missing === "letter" ? 15 : 10,
        priority: 20,
        order: Date.parse(p.updatedAt),
      });
  }
  // A zero weekly budget is explicit: do not schedule project work until the owner changes it.
  if (snapshot.weeklyHours > 0)
    for (const p of snapshot.projects) {
      const next = projectMilestones.find((m) => !p.completed.includes(m));
      if (next)
        suggestions.push({
          key: `project:${p.id}`,
          kind: `project-${next}`,
          detail: p.title,
          href: `/projects/?record=${p.id}`,
          minutes: 20,
          priority: 30,
          order: Date.parse(p.createdAt),
        });
    }
  const { hasPreferences, hasSavedSearches, lastReviewedAt } = snapshot.radar;
  const needsReview =
    hasPreferences && (!lastReviewedAt || now - Date.parse(lastReviewedAt) >= 86400000);
  let radarKind: DailyKind | undefined;
  if (needsReview) radarKind = "radar-review";
  else if (hasSavedSearches) radarKind = "radar-saved-searches";
  else if (!hasPreferences) radarKind = "radar-setup";

  if (radarKind)
    suggestions.push({
      key: "radar",
      kind: radarKind,
      detail: "",
      href: radarKind === "radar-saved-searches" ? savedRadarSearchHref : "/radar/",
      minutes: 10,
      priority: 50,
      order: 0,
    });
  return suggestions;
}
/** Priorities precede variety. Lower-priority repeated activity types cannot occupy all three slots. */
export function selectDailyActions<
  T extends { key: string; minutes: number; priority: number; order: number; category: string },
>(candidates: readonly T[], budget: number): T[] {
  const selected: T[] = [],
    seen = new Set<string>(),
    categories = new Set<string>();
  const sorted = [...candidates].sort(
    (a, b) => a.priority - b.priority || a.order - b.order || a.key.localeCompare(b.key),
  );
  let remaining = Math.max(0, budget);
  for (const c of sorted) {
    if (selected.length === 3) break;
    if (seen.has(c.key) || !Number.isFinite(c.minutes) || c.minutes <= 0 || c.minutes > remaining)
      continue;
    if (c.priority > 0 && categories.has(c.category)) continue;
    seen.add(c.key);
    categories.add(c.category);
    remaining -= c.minutes;
    selected.push(c);
  }
  return selected;
}
