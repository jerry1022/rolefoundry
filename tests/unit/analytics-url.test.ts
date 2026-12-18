import { expect, it } from "vitest";
import { safeAnalyticsEvent } from "../../src/lib/analytics-url";

const origin = "https://rolefoundry.vercel.app";
const view = (url: string) => safeAnalyticsEvent({ type: "pageview", url }, origin)?.url;

it("keeps page counts without attaching job searches, local anchors, or interview context", () => {
  for (const path of [
    "/",
    "/jobs/",
    "/jobs/companies/",
    "/interviews/",
    "/warmup/",
    "/applications/",
    "/courses/challenges/rag-citations/zh-tw/",
    "/roles/57631e0b-b8c3-4752-8a91-a36e92ac0f08/",
  ]) {
    expect(view(path + "?q=private&session=opaque&location=Tokyo&job=private#token")).toBe(
      origin + path,
    );
  }
  expect(
    safeAnalyticsEvent({ type: "event", url: origin + "/resume/?draft=private#token" }, origin),
  ).toEqual({ type: "event", url: origin + "/resume/" });
});

it("only reconstructs fixed campaign values and rejects duplicate labels", () => {
  for (const tracking of [
    "utm_source=github&utm_medium=referral&utm_campaign=project_about",
    "utm_source=github&utm_medium=referral&utm_campaign=company_skills",
    "utm_source=github&utm_medium=referral&utm_campaign=course_jobs",
    "utm_source=rolefoundry_feed&utm_medium=rss",
  ]) {
    const href = origin + "/?" + tracking;
    expect(view(href + "&q=personal&utm_content=private#follow")).toBe(href);
    expect(view(href + "&utm_source=private")).toBe(origin + "/");
  }
  expect(view("/?utm_source=github&utm_medium=referral&utm_campaign=personal")).toBe(origin + "/");
});

it("drops private handoffs, malformed paths, and foreign origins", () => {
  for (const href of [
    "/account/?code=opaque",
    "/admin/",
    "/api/example",
    "/proof/",
    "/share/#draft",
    "/name%40example.com/",
    "//example.org/jobs/",
    "https://user@rolefoundry.vercel.app/jobs/",
    "http://[",
  ])
    expect(view(href)).toBeUndefined();
});
