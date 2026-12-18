import { expect, it } from "vitest";
import {
  formatCreditSubtotal,
  reportCreditEstimate,
} from "../../src/modules/interview/credit-checkout";

const pack = { credits: 3, currency: "USD", subtotalMinor: 1099 };

it("applies available credits before rounding up to whole packs", () => {
  expect(reportCreditEstimate(2, 5, pack)).toEqual({ packs: 0, subtotalMinor: 0, remaining: 3 });
  expect(reportCreditEstimate(7, 1, pack)).toEqual({ packs: 2, subtotalMinor: 2198, remaining: 0 });
  expect(reportCreditEstimate(8, 1, pack)).toEqual({ packs: 3, subtotalMinor: 3297, remaining: 2 });
});

it("keeps integer subtotals in the configured currency, including zero-decimal yen", () => {
  const yen = { credits: 4, currency: "JPY", subtotalMinor: 1200 };
  const result = reportCreditEstimate(5, 0, yen);
  expect(formatCreditSubtotal("ja", yen.currency, result.subtotalMinor)).toContain("2,400");
  expect(formatCreditSubtotal("en", pack.currency, pack.subtotalMinor)).toBe("$10.99");
});
