import { connection } from "next/server";
import type { Metadata } from "next";
import { JobsWorkspace } from "@/components/jobs/entry";
import { publicCatalogContext } from "@/modules/jobs/server";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { jobFeedHref, jobSearchFields, jobSearchQuery } from "@/modules/jobs/search-link";
import { querySchema } from "@/modules/jobs/model";
import { ApplicationError } from "@/modules/platform/errors";
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") return { title: "Discover roles" };
  const params = await searchParams,
    query = jobSearchQuery(params),
    filtered = !query || jobSearchFields.some((key) => !!query[key]);
  return {
    title: "Discover roles",
    alternates: {
      canonical: publicSiteOrigin() + "/jobs/",
      ...(query && { types: { "application/rss+xml": publicSiteOrigin() + jobFeedHref(query) } }),
    },
    robots: { index: !filtered && process.env.VERCEL_ENV !== "preview", follow: true },
  };
}
export default async function JobsPage({ searchParams }: Props) {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true") {
    await connection();
    const parsed = jobSearchQuery(await searchParams),
      query = parsed ?? querySchema.parse({});
    const initialNotice = parsed
      ? undefined
      : "This search link is invalid. Showing all published roles.";
    try {
      return (
        <JobsWorkspace
          initialQuery={query}
          initialNotice={initialNotice}
          initialPage={await publicCatalogContext().list(query)}
        />
      );
    } catch (error) {
      return (
        <JobsWorkspace
          initialQuery={query}
          initialNotice={initialNotice}
          initialError={
            error instanceof ApplicationError
              ? error.message
              : "The public catalog is temporarily unavailable."
          }
        />
      );
    }
  }
  return <JobsWorkspace />;
}
