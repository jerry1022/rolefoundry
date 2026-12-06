"use client";
import { JobsScreen } from "../demo/jobs";
import { CatalogScreen } from "./catalog-screen";
import { createCatalogClient, createBookmarkClient } from "@/modules/jobs/adapters/http-client";
import { createSkillClient } from "@/modules/skills/adapters/http-client";
import { jobSearchHref } from "@/modules/jobs/search-link";
import type { JobQuery, CatalogPage } from "@/modules/jobs/model";
const catalog = createCatalogClient(),
  bookmarks = createBookmarkClient(),
  skills = createSkillClient();
export function JobsWorkspace({
  initialPage,
  initialError,
  initialQuery,
  initialNotice,
}: {
  initialPage?: CatalogPage;
  initialError?: string;
  initialQuery?: JobQuery;
  initialNotice?: string;
} = {}) {
  return process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" ? (
    <CatalogScreen
      key={initialQuery ? jobSearchHref(initialQuery) : "/jobs/"}
      catalog={catalog}
      bookmarks={bookmarks}
      skills={skills}
      initialPage={initialPage}
      initialError={initialError}
      initialQuery={initialQuery}
      initialNotice={initialNotice}
    />
  ) : (
    <JobsScreen />
  );
}
