import type { CareerPathId } from "../jobs/specializations";
import { roleLabs } from "./role-labs";

export type Trial = "original" | "first" | "second";
type Metrics = [number, number];
type Row = Record<string, string>;

function classifier(rows: Row[], label: string, threshold: number): Metrics {
  const misses = rows.filter((r) => r[label] === "1" && Number(r.score) < threshold).length;
  const falseAlarms = rows.filter((r) => r[label] === "0" && Number(r.score) >= threshold).length;
  return [misses, falseAlarms];
}

// Each trial starts from a fresh copy of the authored sample. No user-uploaded rows
// or executable notebook data enter the browser simulation.
export function labTrial(id: CareerPathId, trial: Trial): Metrics {
  const [header, ...values] = roleLabs[id].csv.split("\n").map((line) => line.split(","));
  const rows: Row[] = values.map((cells) =>
    Object.fromEntries(header.map((key, i) => [key, cells[i]])),
  );
  const original = trial === "original";
  const first = trial === "first";
  switch (id) {
    case "ai-llm-applications": {
      if (!original) {
        const target = rows.find((r) => r.case_id === (first ? "Q3" : "Q5"))!;
        target.retrieved_days = target.policy_days;
      }
      const relevant = rows.filter((r) => r.retrieved_days === r.policy_days);
      return [relevant.length, relevant.filter((r) => r.answer_days === r.policy_days).length];
    }
    case "machine-learning":
    case "computer-vision-edge":
      return classifier(
        rows,
        id === "machine-learning" ? "churned" : "defect",
        original ? 0.5 : first ? 0.4 : 0.65,
      );
    case "data-analytics-science": {
      const events = rows.filter((r) => r.variant === "B");
      if (!original) events.push({ visitor: first ? "V4" : "V5", converted: "1" });
      const wins = events.filter((r) => r.converted === "1");
      const visitors = (group: Row[]) => new Set(group.map((r) => r.visitor)).size;
      return [(100 * wins.length) / events.length, (100 * visitors(wins)) / visitors(events)];
    }
    case "data-engineering": {
      const extra = { source: "shop", order_id: "O2", revision: "2", units: "9" };
      if (!original) {
        if (first) rows.push(extra);
        else rows.unshift(extra);
      }
      const latest = new Map<string, Row>();
      for (const row of rows) {
        const key = row.source + ":" + row.order_id;
        const saved = latest.get(key);
        if (!saved || Number(saved.revision) < Number(row.revision)) latest.set(key, row);
      }
      return [latest.size, [...latest.values()].reduce((sum, r) => sum + Number(r.units), 0)];
    }
    case "mlops-platform": {
      const requests = rows
        .filter((r) => r.version === "candidate")
        .flatMap((r) => Array<number>(Number(r.requests)).fill(Number(r.latency_ms)));
      if (first) requests[requests.indexOf(360)] = 60;
      if (trial === "second") requests[requests.indexOf(60)] = 360;
      requests.sort((a, b) => a - b);
      return [
        requests.reduce((sum, n) => sum + n, 0) / requests.length,
        requests[Math.ceil(requests.length * 0.95) - 1],
      ];
    }
    case "ai-product-consulting": {
      const group = rows;
      const rework = group.filter((r) => r.needs_rework === "1").length;
      const minutes = group.reduce(
        (n, r) => n + Number(r.manual_min) - Number(r.assisted_min) - Number(r.review_min),
        0,
      );
      const cost = rework * (original ? 0 : first ? 6 : 12);
      return [cost, minutes - cost];
    }
    case "ai-automation-operations": {
      const unique = rows.filter(
        (r, i) => rows.findIndex((other) => other.document === r.document) === i,
      );
      const above = unique.filter(
        (r) => Number(r.confidence) >= (original ? 0.9 : first ? 0.6 : 0.95),
      );
      const eligible = above.filter((r) => r.amount_present === "1");
      return [eligible.length, unique.length - eligible.length];
    }
    case "ai-research": {
      if (!original)
        rows.push({ seed: "44", variant: "without_context", accuracy: first ? "0.86" : "0.99" });
      const deltas = rows
        .filter((r) => r.variant === "full")
        .flatMap((r) => {
          const pair = rows.find((p) => p.seed === r.seed && p.variant === "without_context");
          return pair ? [Number(r.accuracy) - Number(pair.accuracy)] : [];
        });
      return [deltas.length, (100 * deltas.reduce((sum, x) => sum + x, 0)) / deltas.length];
    }
    case "ai-design-content": {
      const considered = original ? rows : rows.filter((r) => r.version === (first ? "A" : "B"));
      return [
        considered.filter((r) => r.deadline_days !== r.output_days).length,
        considered.filter((r) => r.original_tone !== r.output_tone).length,
      ];
    }
  }
}
