import { expect, it, vi } from "vitest";
import {
  changeCompanyFollow,
  companyFollowLimit,
  parseCompanyFollows,
} from "../../src/components/jobs/followed-companies";

it("accepts only distinct company names and safe review timestamps", () => {
  const good = { company: "Example", through: 700 };
  expect(parseCompanyFollows(JSON.stringify([good]))).toEqual([good]);
  for (const data of [
    [good, { ...good, company: " ＥXAMPLE  " }],
    [{ ...good, through: -1 }],
    [{ ...good, through: 0.1 }],
    [{ ...good, company: " " }],
    [{ ...good, search: "Taipei" }],
    Array.from({ length: companyFollowLimit + 1 }, (_, i) => ({ ...good, company: String(i) })),
  ])
    expect(parseCompanyFollows(JSON.stringify(data))).toBeNull();
  for (const raw of [null, "", "{", "[]".padEnd(48001)])
    expect(parseCompanyFollows(raw)).toBeNull();
});

it("preserves other follows, refuses stale changes and removes the last record", () => {
  let raw: string | null = null;
  vi.stubGlobal("window", {
    localStorage: {
      getItem: () => raw,
      setItem: (_: string, value: string) => {
        raw = value;
      },
      removeItem: () => {
        raw = null;
      },
    },
    dispatchEvent: vi.fn(),
  });
  try {
    expect(changeCompanyFollow("Example", undefined, 70)).toBe(true);
    expect(changeCompanyFollow("Example UK", undefined, 71)).toBe(true);
    expect(changeCompanyFollow("EXAMPLE", undefined, 72)).toBe(false);
    expect(changeCompanyFollow("example", 70, 69)).toBe(false);
    expect(changeCompanyFollow("example", 70, 90)).toBe(true);
    expect(changeCompanyFollow("Example", 70, undefined)).toBe(false);
    expect(changeCompanyFollow("Ｅxample", 90, undefined)).toBe(true);
    expect(parseCompanyFollows(raw)).toEqual([{ company: "Example UK", through: 71 }]);
    expect(changeCompanyFollow("Example UK", 71, undefined)).toBe(true);
    expect(raw).toBeNull();
    raw = "broken";
    expect(changeCompanyFollow("Example", undefined, 72)).toBe(false);
    expect(raw).toBe("broken");
  } finally {
    vi.unstubAllGlobals();
  }
});
