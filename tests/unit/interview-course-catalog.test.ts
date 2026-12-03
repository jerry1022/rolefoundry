import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
vi.mock("server-only", () => ({}));
import { SupabaseCourseCatalog } from "../../src/modules/learning/adapters/supabase";
import { PublishedInterviewCourses } from "../../src/modules/interview/adapters/supabase";
type Page = Awaited<ReturnType<SupabaseCourseCatalog["list"]>>;
const page = (length: number, nextCursor: string | null): Page => ({
  data: Array.from({ length }, (_, i) => ({ id: `authored-resource-${i}` })) as Page["data"],
  nextCursor,
  revision: 1,
  dictionaryVersion: 1,
});
afterEach(() => vi.restoreAllMocks());
describe("interview published resource coverage", () => {
  it("includes reviewed resources beyond the public catalog's first twenty", async () => {
    const listing = vi
      .spyOn(SupabaseCourseCatalog.prototype, "list")
      .mockResolvedValueOnce(page(20, "page-two"))
      .mockResolvedValueOnce(page(10, null));
    expect(await new PublishedInterviewCourses({} as SupabaseClient).list()).toHaveLength(30);
    expect(listing).toHaveBeenNthCalledWith(2, { cursor: "page-two" });
  });
  it("fails explicitly instead of silently truncating an oversized resource bank", async () => {
    vi.spyOn(SupabaseCourseCatalog.prototype, "list").mockResolvedValue(page(20, "next"));
    await expect(new PublishedInterviewCourses({} as SupabaseClient).list()).rejects.toMatchObject({
      code: "RF_LEARNING_LIMIT",
    });
  });
});
