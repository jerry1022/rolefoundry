import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
vi.mock("server-only", () => ({}));
import { SupabaseCourseCatalog } from "../../src/modules/learning/adapters/supabase";
import { PublishedInterviewCourses } from "../../src/modules/interview/adapters/supabase";

type Page = Awaited<ReturnType<SupabaseCourseCatalog["list"]>>;
const resource = (id: string, version = 1) => ({ id, version }) as Page["data"][number];
const page = (data: Page["data"], nextCursor: string | null = null): Page => ({
  data,
  nextCursor,
  revision: 1,
  dictionaryVersion: 1,
});
const catalog = () => new PublishedInterviewCourses({} as SupabaseClient);
const active = new AbortController().signal;
afterEach(() => vi.restoreAllMocks());

describe("interview published resource coverage", () => {
  it("loads each distinct skill, follows its cursor, and retains only the latest version of each course", async () => {
    const listing = vi
      .spyOn(SupabaseCourseCatalog.prototype, "list")
      .mockImplementation(async ({ skill, cursor }) => {
        if (skill === "evaluation")
          return page([resource("shared", 2), resource("evaluation-only")]);
        if (cursor === "rag-page-2") return page([resource("rag-only")]);
        return page([resource("shared")], "rag-page-2");
      });
    const result = await catalog().list(["rag", "evaluation", "rag"], active);
    expect(result.coverage).toBe("complete");
    expect(result.courses).toEqual([
      resource("shared", 2),
      resource("rag-only"),
      resource("evaluation-only"),
    ]);
    expect(listing).toHaveBeenCalledTimes(3);
    expect(listing).toHaveBeenCalledWith(
      { skill: "rag", cursor: "rag-page-2" },
      expect.any(AbortSignal),
    );
    expect(listing.mock.calls.every(([query]) => Boolean(query.skill))).toBe(true);
  });

  it("returns candidates and explicitly marks partial coverage when a relevant skill exceeds the budget", async () => {
    let calls = 0;
    const listing = vi
      .spyOn(SupabaseCourseCatalog.prototype, "list")
      .mockImplementation(async () => page([resource(`authored-${++calls}`)], `next-${calls}`));
    const result = await catalog().list(["evaluation"], active);
    expect(result.coverage).toBe("limited");
    expect(result.courses).toHaveLength(5);
    expect(listing).toHaveBeenCalledTimes(5);
  });

  it("uses a successful skill lookup if a second lookup fails", async () => {
    vi.spyOn(SupabaseCourseCatalog.prototype, "list").mockImplementation(async ({ skill }) => {
      if (skill === "rag") throw new Error("fixture catalog unavailable");
      return page([resource("evaluation-only")]);
    });
    await expect(catalog().list(["rag", "evaluation"], active)).resolves.toEqual({
      coverage: "limited",
      courses: [resource("evaluation-only")],
    });
    await expect(catalog().list(["rag"], active)).resolves.toEqual({
      coverage: "unavailable",
      courses: [],
    });
  });

  it("skips catalog reads when feedback needs no relevant courses and respects owner cancellation", async () => {
    const lookup = vi.spyOn(SupabaseCourseCatalog.prototype, "list");
    await expect(catalog().list([], active)).resolves.toEqual({
      coverage: "complete",
      courses: [],
    });
    const owner = new AbortController();
    owner.abort();
    await expect(catalog().list(["rag"], owner.signal)).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(lookup).not.toHaveBeenCalled();
  });
});
