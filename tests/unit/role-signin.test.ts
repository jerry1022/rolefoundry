import { it, expect } from "vitest";
import { accountReturnTarget } from "../../src/lib/account-return";
import { interviewRequirementSignInHref } from "../../src/modules/jobs/requirement-focus";
import {
  comparisonSignInHref,
  roleSignInHref,
  roleReturnTarget,
} from "../../src/modules/jobs/role-signin";
import {
  externalRoleDraftFromHash,
  externalTrackerContext,
  externalTrackerDraftHref,
  externalTrackerFromCatalog,
  externalTrackerSignIn,
} from "../../src/modules/applications/external-entry";
const id = "00000000-0000-4000-8000-0000000000a1";
it("keeps the public job, version and exact requirement through mock interview sign-in", () => {
  const version = "00000000-0000-4000-8000-0000000000b2";
  const query = `job=${id}&version=${version}&requirement=2`;
  const signin = interviewRequirementSignInHref(`${query}&fromApplication=${id}`);
  expect(signin).toBe(`/account/?returnInterviewRequirement=1&${query}`);
  expect(accountReturnTarget(`?returnInterviewRequirement=1&${query}`)).toEqual({
    kind: "interview-requirement",
    href: `/interviews/?${query}`,
  });
  expect(interviewRequirementSignInHref(`${query}&session=${id}`)).toBeNull();
  for (const extra of ["&requirement=3", "&next=https://external.invalid", `&returnRole=${id}`]) {
    expect(accountReturnTarget(`?returnInterviewRequirement=1&${query}${extra}`)).toBeNull();
  }
  expect(accountReturnTarget(`?returnInterviewRequirement=1&job=${id}&version=${version}&requirement=02`))
    .toBeNull();
  expect(accountReturnTarget(`?returnInterviewRequirement=1&${query}`, "#other")).toBeNull();
});
it("uses only fixed work-sample draft destinations", () => {
  expect(accountReturnTarget("?returnWorkSample=1")).toEqual({
    kind: "work-sample",
    href: "/skills/?draft=work-sample#capability-evidence",
  });
  expect(accountReturnTarget("?returnWorkSample=ai-product-pilot")).toEqual({
    kind: "work-sample",
    href: "/skills/?draft=ai-product-pilot#capability-evidence",
  });
  expect(accountReturnTarget("?returnWorkSample=rag-benchmark")).toEqual({
    kind: "work-sample",
    href: "/skills/?draft=rag-benchmark#capability-evidence",
  });
  expect(accountReturnTarget("?returnWorkSample=agent-evaluation")).toEqual({
    kind: "work-sample",
    href: "/skills/?draft=agent-evaluation#capability-evidence",
  });
  for (const search of [
    "?returnWorkSample=1&returnWorkSample=1",
    "?returnWorkSample=https%3A%2F%2Fexternal.invalid",
    "?returnWorkSample=1&next=%2F%2Fexternal.invalid",
    `?returnWorkSample=1&returnRole=${id}`,
  ]) {
    expect(accountReturnTarget(search)).toBeNull();
  }
  expect(accountReturnTarget("?returnWorkSample=1", "#text")).toBeNull();
  expect(accountReturnTarget(`?returnRole=${id}`)).toEqual(roleReturnTarget(`?returnRole=${id}`));
});
it("keeps only a known practice skill or topic after radar sign-in", () => {
  expect(accountReturnTarget("?returnLearningRadar=rag")).toEqual({
    kind: "learning-radar",
    href: "/radar/?from=learning&requiredSkill=rag",
  });
  expect(accountReturnTarget("?returnLearningRadar=model-monitoring")).toEqual({
    kind: "learning-radar",
    href: "/radar/?from=learning&topic=model-monitoring",
  });
  expect(accountReturnTarget("?returnLearningRadar=python")).toEqual({
    kind: "learning-radar",
    href: "/radar/?from=learning&requiredSkill=python",
  });
  for (const search of [
    "?returnLearningRadar=python-extra",
    "?returnLearningRadar=rag&returnLearningRadar=sql",
    "?returnLearningRadar=rag&next=https://external.invalid",
    "?returnLearningRadar=https%3A%2F%2Fexternal.invalid",
  ]) {
    expect(accountReturnTarget(search)).toBeNull();
  }
  expect(accountReturnTarget("?returnLearningRadar=sql", "#another-destination")).toBeNull();
});
it("preserves only the selected public role across sign-in", () => {
  expect(roleSignInHref(id)).toBe(`/account/?returnRole=${id}`);
  expect(roleReturnTarget(new URL(roleSignInHref(id), "https://example.invalid").search)).toEqual({
    kind: "role",
    href: `/roles/${id}/`,
  });
  expect(roleReturnTarget(`?returnRole=${id.toUpperCase()}&next=https://external.invalid`)).toEqual(
    { kind: "role", href: `/roles/${id}/` },
  );
});
it("returns an explicit tracker destination with only the selected public role", () => {
  expect(roleSignInHref(id, "tracking")).toBe(`/account/?returnTrackingRole=${id}`);
  expect(
    roleReturnTarget(`?returnTrackingRole=${id.toUpperCase()}&next=https://external.invalid`),
  ).toEqual({ kind: "tracking", href: `/applications/?job=${id}` });
});
it("returns to the external tracker form without carrying user-provided data", () => {
  expect(roleReturnTarget("?returnExternalRole=1&next=https://external.invalid")).toEqual({
    kind: "external",
    href: "/applications/?add=external",
  });
});
it("carries only an allowed job search through the external tracker handoff", () => {
  const search = { q: "llm", location: "東京", limit: 20, cursor: "not-carried" };
  const tracker = externalTrackerFromCatalog(search);
  const signIn = externalTrackerSignIn(search);
  expect(tracker).toBe(
    "/applications/?add=external&from=job-search&q=llm&location=%E6%9D%B1%E4%BA%AC",
  );
  expect(roleReturnTarget(signIn.split("?")[1])).toEqual({ kind: "external", href: tracker });
  expect(externalTrackerContext(tracker.split("?")[1])).toMatchObject({
    adding: true,
    catalogQuery: { q: "llm", location: "東京" },
  });
  expect(externalTrackerContext(`from=job-search&q=llm&application=${id}`)).toMatchObject({
    adding: false,
    catalogQuery: { q: "llm" },
  });
  for (const suffix of [
    "&q=duplicate",
    "&next=https%3A%2F%2Fexternal.invalid",
    "&from=job-search",
    "&salaryDisclosure=unknown",
  ]) {
    expect(roleReturnTarget(signIn.split("?")[1] + suffix)).toEqual({
      kind: "external",
      href: "/applications/?add=external",
    });
    expect(externalTrackerContext(tracker.split("?")[1] + suffix).catalogQuery).toBeNull();
  }
});
it("carries a validated external role in the fragment through sign-in and back", () => {
  const draft = {
    title: "機器學習工程師 + R&D",
    company: "東京 AI",
    externalUrl: "https://jobs.example.invalid/apply?team=ml&locale=ja#role",
  };
  const tracker = new URL(externalTrackerDraftHref(draft), "https://example.invalid");
  expect(tracker.search).toBe("?add=external");
  expect(externalTrackerContext(tracker.search, tracker.hash)).toEqual({
    adding: true,
    catalogQuery: null,
    prefill: draft,
  });
  const account = new URL(externalTrackerSignIn(null, draft), tracker);
  expect(account.search).toBe("?returnExternalRole=1");
  expect(roleReturnTarget(account.search, account.hash)).toEqual({
    kind: "external",
    href: tracker.pathname + tracker.search + tracker.hash,
  });
  expect(roleReturnTarget(`?returnRole=${id}`, tracker.hash)?.href).toBe(`/roles/${id}/`);
  expect(
    externalTrackerContext(`?add=external&application=${id}`, tracker.hash).prefill,
  ).toBeNull();
  expect(externalRoleDraftFromHash("#external-role?title=Engineer&company=Studio")).toEqual({
    title: "Engineer",
    company: "Studio",
    externalUrl: null,
  });
});

it("ignores malformed or unrelated external role fragments", () => {
  for (const hash of [
    "#external-role?title=Engineer",
    "#external-role?title=Engineer&company=Studio&title=Duplicate",
    "#external-role?title=Engineer&company=Studio&next=https%3A%2F%2Fexternal.invalid",
    "#external-role?title=Engineer&company=Studio&url=http%3A%2F%2Fexternal.invalid",
    "#external-role?title=Engineer&company=Studio&url=https%3A%2F%2Ftest%3Apass%40external.invalid",
    "#external-role?title=" + "x".repeat(8192),
    "#application-work-sample",
  ]) {
    expect(externalRoleDraftFromHash(hash)).toBeNull();
    expect(roleReturnTarget("?returnExternalRole=1", hash)).toEqual({
      kind: "external",
      href: "/applications/?add=external",
    });
  }
});
it("rejects missing, duplicate, oversized and URL-shaped return values", () => {
  for (const search of [
    "",
    "?next=https://external.invalid",
    "?returnRole=",
    `?returnRole=${id}&returnRole=${id}`,
    `?returnRole=${id}&returnTrackingRole=${id}`,
    `?returnRole=${id}&returnExternalRole=1`,
    "?returnExternalRole=1&returnExternalRole=1",
    "?returnExternalRole=https%3A%2F%2Fexternal.invalid",
    `?returnTrackingRole=${id}&returnTrackingRole=${id}`,
    "?returnTrackingRole=https%3A%2F%2Fexternal.invalid",
    "?returnRole=https%3A%2F%2Fexternal.invalid",
    "?returnRole=%2F%2Fexternal.invalid",
    `?returnRole=${id}%2F..%2Faccount`,
    "?returnRole=javascript%3Aalert(1)",
    "?returnRole=%00" + id,
    "?returnRole=" + "a".repeat(4096),
  ])
    expect(roleReturnTarget(search)).toBeNull();
  expect(roleSignInHref("https://external.invalid")).toBe("/account/");
});
it("rebuilds a public shortlist after sign-in from distinct role IDs only", () => {
  const other = "00000000-0000-4000-8000-0000000000b2";
  const href = comparisonSignInHref([id, other.toUpperCase()]);
  expect(href).toBe(`/account/?returnComparison=${id},${other}`);
  expect(roleReturnTarget(href.split("?")[1] + "&next=https://external.invalid")).toEqual({
    kind: "comparison",
    href: `/compare/?jobs=${id},${other}`,
  });
  expect(comparisonSignInHref([id, id])).toBe("/account/");
  expect(roleReturnTarget(`?returnComparison=${id},${other}&returnRole=${id}`)).toBeNull();
  expect(roleReturnTarget(`?returnComparison=${id},https://external.invalid`)).toBeNull();
});

it("only returns to a single public interview path without extra context", () => {
  const search = "?returnInterviewPath=data-engineering";
  expect(accountReturnTarget(search)).toEqual({
    kind: "interview-path",
    href: "/interviews/?path=data-engineering",
  });
  for (const extra of ["&returnInterviewPath=data-engineering", "&job=x", "&answer=test", "&returnRole=" + id]) {
    expect(accountReturnTarget(search + extra)).toBeNull();
  }
  expect(accountReturnTarget(search, "#untrusted")).toBeNull();
  expect(accountReturnTarget("?returnInterviewPath=//example.org")).toBeNull();
  expect(accountReturnTarget("?returnInterviewPath=unknown")).toBeNull();
});
