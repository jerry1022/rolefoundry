import type { CareerPathId } from "../jobs/specializations";

// Synthetic, deliberately small fixtures. Only these authored values enter executable cells.
// Keep data independent of the reader's answers, URL, workspace and downloaded files.
type Lab = { csv: string; analysis: string; check: string };
export const roleLabs = {
  "ai-llm-applications": {
    csv: `case_id,policy_days,retrieved_days,answer_days
Q1,14,14,30
Q2,30,30,30
Q3,7,missing,7
Q4,14,missing,abstain
Q5,7,14,14
Q6,14,14,14`,
    analysis: `def audit(row):
    evidence = row["retrieved_days"]
    answer = row["answer_days"]
    if evidence == "missing":
        return "abstained" if answer == "abstain" else "unsupported"
    if evidence != row["policy_days"]:
        return "wrong_passage"
    return "grounded" if evidence == answer else "answer_error"

labels = {r["case_id"]: audit(r) for r in rows}
print(labels)`,
    check: `assert labels["Q1"] == "answer_error"
assert labels["Q3"] == "unsupported"
assert labels["Q4"] == "abstained"
assert labels["Q5"] == "wrong_passage"`,
  },
  "machine-learning": {
    csv: `customer,churned,score
C1,0,0.15
C2,0,0.62
C3,1,0.84
C4,0,0.08
C5,1,0.44
C6,0,0.24
C7,0,0.34
C8,0,0.10`,
    analysis: `def compare(threshold):
    outcomes = [(int(r["churned"]), float(r["score"]) >= threshold) for r in rows]
    hits = sum(y == 1 and p for y, p in outcomes)
    missed = sum(y == 1 and not p for y, p in outcomes)
    false_alarms = sum(y == 0 and p for y, p in outcomes)
    return {"hits": hits, "missed": missed, "false_alarms": false_alarms}

print("Always predict no churn:", compare(float("inf")))
print("At 0.50:", compare(0.50))`,
    check: `assert compare(0.50) == {"hits": 1, "missed": 1, "false_alarms": 1}
assert compare(float("inf"))["missed"] == 2`,
  },
  "data-analytics-science": {
    csv: `event,visitor,variant,converted
E1,V1,A,0
E2,V1,A,1
E3,V2,A,0
E4,V3,A,0
E5,V4,B,1
E6,V4,B,1
E7,V5,B,0
E8,V6,B,0`,
    analysis: `def rates(variant):
    events = [r for r in rows if r["variant"] == variant]
    wins = [r for r in events if r["converted"] == "1"]
    people = {r["visitor"] for r in events}
    converted = {r["visitor"] for r in wins}
    return len(wins) / len(events), len(converted) / len(people)

for key in ("A", "B"):
    print(key, "per event, per visitor:", rates(key))`,
    check: `assert rates("A")[0] != rates("B")[0]
assert rates("A")[1] == rates("B")[1] == 1 / 3`,
  },
  "data-engineering": {
    csv: `source,order_id,revision,units
web,O1,1,3
shop,O2,1,2
web,O1,1,3
shop,O2,2,4
web,O3,1,1
shop,O2,1,2`,
    analysis: `def replay(batch):
    latest = {}
    for r in batch:
        key = (r["source"], r["order_id"])
        revision = int(r["revision"])
        if key not in latest or revision > int(latest[key]["revision"]):
            latest[key] = r
    return sum(int(r["units"]) for r in latest.values())

print("Raw units:", sum(int(r["units"]) for r in rows))
print("Latest units after replay:", replay(rows + rows))`,
    check: `assert replay(rows) == replay(rows + rows) == 8
assert replay(reversed(rows)) == 8`,
  },
  "mlops-platform": {
    csv: `version,latency_ms,requests
stable,90,15
stable,180,4
stable,520,1
candidate,60,18
candidate,360,2`,
    analysis: `from math import ceil

def summary(version):
    sample = sorted(int(r["latency_ms"]) for r in rows
                    if r["version"] == version for _ in range(int(r["requests"])))
    p95 = sample[ceil(len(sample) * 0.95) - 1]
    return {"mean": sum(sample) / len(sample), "p95": p95, "within_250ms": p95 <= 250}

for version in ("stable", "candidate"):
    print(version, summary(version))`,
    check: `assert summary("candidate")["mean"] < summary("stable")["mean"]
assert summary("stable")["p95"] == 180
assert summary("candidate")["p95"] == 360`,
  },
  "computer-vision-edge": {
    csv: `frame,light,defect,score,latency_ms
F1,bright,1,0.90,20
F2,bright,1,0.77,23
F3,bright,0,0.12,20
F4,bright,0,0.46,21
F5,dim,1,0.64,32
F6,dim,1,0.42,35
F7,dim,0,0.48,30
F8,dim,0,0.10,31`,
    analysis: `def evaluate(light, threshold=0.5):
    sample = [r for r in rows if r["light"] == light]
    misses = sum(r["defect"] == "1" and float(r["score"]) < threshold for r in sample)
    false_alarms = sum(r["defect"] == "0" and float(r["score"]) >= threshold for r in sample)
    return misses, false_alarms, max(int(r["latency_ms"]) for r in sample)

for light in ("bright", "dim"):
    print(light, "missed, false alarms, slowest ms:", evaluate(light))`,
    check: `assert evaluate("bright") == (0, 0, 23)
assert evaluate("dim") == (1, 0, 35)`,
  },
  "ai-product-consulting": {
    csv: `case_id,priority,manual_min,assisted_min,review_min,needs_rework
T1,routine,12,5,2,0
T2,routine,9,3,2,0
T3,urgent,18,8,6,1
T4,routine,10,4,4,0
T5,urgent,16,8,9,1`,
    analysis: `def pilot(group):
    saved = sum(int(r["manual_min"]) - int(r["assisted_min"]) - int(r["review_min"])
                for r in group)
    rework = sum(int(r["needs_rework"]) for r in group)
    return {"minutes_before_rework": saved, "rework_cases": rework}

print("All:", pilot(rows))
routine = [r for r in rows if r["priority"] == "routine"]
print("Routine:", pilot(routine))`,
    check: `assert pilot(rows)["rework_cases"] == 2
assert pilot(routine) == {"minutes_before_rework": 11, "rework_cases": 0}`,
  },
  "ai-automation-operations": {
    csv: `event,document,amount_present,confidence
E1,D1,1,0.97
E2,D2,0,0.99
E3,D3,1,0.63
E4,D1,1,0.97
E5,D4,1,0.90`,
    analysis: `def route(batch, threshold=0.90):
    decisions, seen = {}, set()
    for r in batch:
        key = r["document"]
        if key in seen:
            action = "duplicate"
        elif r["amount_present"] == "0" or float(r["confidence"]) < threshold:
            action = "manual_review"
        else:
            action = "ready_for_review"
        seen.add(key)
        decisions[r["event"]] = action
    return decisions

print(route(rows))`,
    check: `assert route(rows)["E2"] == "manual_review"
assert route(rows)["E4"] == "duplicate"
assert route(rows)["E5"] == "ready_for_review"`,
  },
  "ai-research": {
    csv: `seed,variant,accuracy
11,full,0.81
11,without_context,0.78
22,full,0.83
22,without_context,0.84
33,full,0.82
33,without_context,0.80
44,full,0.92`,
    analysis: `def paired_deltas(batch):
    runs = {(r["seed"], r["variant"]): float(r["accuracy"]) for r in batch}
    seeds = {seed for seed, _ in runs}
    paired = {s: round(runs[s, "full"] - runs[s, "without_context"], 3)
              for s in sorted(seeds) if (s, "full") in runs and (s, "without_context") in runs}
    return paired, sorted(seeds - set(paired))

deltas, missing = paired_deltas(rows)
print("Paired differences:", deltas, "unpaired seeds:", missing)
print("Mean paired change:", sum(deltas.values()) / len(deltas))`,
    check: `assert missing == ["44"]
assert deltas == {"11": 0.03, "22": -0.01, "33": 0.02}`,
  },
  "ai-design-content": {
    csv: `brief,deadline_days,original_tone,version,output_days,output_tone
B1,14,neutral,A,14,neutral
B1,14,neutral,B,30,neutral
B2,7,warm,A,7,formal
B2,7,warm,B,7,warm
B3,21,formal,A,21,formal
B3,21,formal,B,21,formal`,
    analysis: `def flag(row):
    if row["deadline_days"] != row["output_days"]:
        return "fact_changed"
    if row["original_tone"] != row["output_tone"]:
        return "tone_changed"
    return "review_text"

for r in rows:
    print(r["brief"], r["version"], flag(r))`,
    check: `assert sum(flag(r) == "fact_changed" for r in rows) == 1
assert sum(flag(r) == "tone_changed" for r in rows) == 1`,
  },
} as const satisfies Record<CareerPathId, Lab>;

export function roleLabCsv(id: CareerPathId) {
  return roleLabs[id].csv.replaceAll("\n", "\r\n") + "\r\n";
}
