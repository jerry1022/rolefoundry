import { expect, it } from "vitest";
import { companySharing, companyShareSkill } from "../../src/modules/jobs/company-share";
import { skillLabels } from "../../src/modules/skills/catalog";
import { safeAnalyticsEvent } from "../../src/lib/analytics-url";

const origin = "https://rolefoundry.vercel.app";

it("builds public guide links exclusively from reviewed skill keys", () => {
  for (const [key, label] of Object.entries(skillLabels)) {
    const skill = companyShareSkill(key);
    const guide = companySharing(origin, skill);
    expect(guide.label).toBe(label);
    expect(guide.canonical).toBe(origin + "/jobs/companies/?requiredSkill=" + key);
    expect(guide.image).toBe(origin + "/jobs/companies/share-card/?skill=" + key);
    expect(guide.share).toBe(
      guide.canonical +
        "&utm_source=rolefoundry_share&utm_medium=referral&utm_campaign=company_skills#company-skills",
    );
    expect(safeAnalyticsEvent({ type: "pageview", url: guide.share }, origin)?.url).toBe(
      origin +
        "/jobs/companies/?utm_source=rolefoundry_share&utm_medium=referral&utm_campaign=company_skills",
    );
  }
});
it("does not reflect arbitrary terms or repeated keys in the card or page metadata", () => {
  for (const key of [
    "private",
    ["python", "sql"],
    "sql&location=private",
    "constructor",
    "__proto__",
    null,
  ]) {
    const parsed = companyShareSkill(key);
    expect(parsed).toBeUndefined();
    const { canonical, image, title } = companySharing(origin, parsed);
    expect(canonical).toBe(origin + "/jobs/companies/");
    expect(image).toBe(origin + "/jobs/companies/share-card/");
    expect(title).toBe("Companies hiring for AI jobs");
  }
});
