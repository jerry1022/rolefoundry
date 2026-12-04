import { it, expect, vi, afterEach } from "vitest";
import { homeLanguageTarget, homeLocalePaths } from "../../src/lib/home-locales";
import { publicHomeMetadata } from "../../src/modules/jobs/home-metadata";
afterEach(() => vi.unstubAllEnvs());
it("only explicit public language choices produce landing URLs, preserving private drafts", () => {
  for (const path of Object.values(homeLocalePaths))
    expect(homeLanguageTarget(path, "ja")).toBe("/ja/");
  for (const path of ["/prepare/", "/applications/", "/roles/123/", "/account/"])
    expect(homeLanguageTarget(path, "zh-TW")).toBeNull();
  expect(homeLanguageTarget("/demo/", "zh-TW", "/demo")).toBe("/demo/zh-tw/");
  expect(homeLanguageTarget("/demolition/", "ja", "/demo")).toBeNull();
});
it("each locale has self canonical metadata and reciprocal absolute alternate URLs", () => {
  vi.stubEnv("ROLEFOUNDRY_PUBLIC_ORIGIN", "https://rolefoundry.vercel.app");
  const languages = {
    en: "https://rolefoundry.vercel.app/",
    "zh-TW": "https://rolefoundry.vercel.app/zh-tw/",
    ja: "https://rolefoundry.vercel.app/ja/",
    "x-default": "https://rolefoundry.vercel.app/",
  };
  for (const locale of ["en", "zh-TW", "ja"] as const) {
    const meta = publicHomeMetadata(locale);
    expect(meta.alternates?.canonical).toBe(languages[locale]);
    expect(meta.alternates?.languages).toEqual(languages);
    expect(meta.description).toBeTruthy();
  }
});
