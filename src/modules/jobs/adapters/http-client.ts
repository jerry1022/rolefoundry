import { z } from "zod";
import { createBrowserTransport } from "../../platform/browser-http";
import { catalogPageSchema, publishedJobSchema, bookmarkPageSchema } from "../model";
import type {
  CatalogClient,
  BookmarkClient,
  CatalogTranslationClient,
  EmployerPostingClient,
} from "../ports";
import {
  sourceReportQueue,
  sourceReportReceipt,
  type SourceReportAdminClient,
  type SourceReportClient,
} from "../source-reports";
import { employerCheckAdminSchema, openingAvailabilitySchema } from "../employer-posting";
function params(input: Record<string, unknown>) {
  return new URLSearchParams(
    Object.entries(input)
      .filter(([, value]) => value !== undefined && value !== "")
      .map(([key, value]) => [key, String(value)]),
  );
}
export function createCatalogClient(fetcher: typeof fetch = fetch): CatalogClient {
  const request = createBrowserTransport(fetcher);
  return {
    list: async (query, signal) =>
      catalogPageSchema.parse(await request(`jobs/?${params(query)}`, { signal })),
    find: async (id, signal) =>
      publishedJobSchema.parse((await request(`jobs/${encodeURIComponent(id)}/`, { signal })).data),
  };
}
export function createBookmarkClient(fetcher: typeof fetch = fetch): BookmarkClient {
  const request = createBrowserTransport(fetcher);
  const result = z.object({ revision: z.number().int().nonnegative() });
  return {
    list: async (query) => bookmarkPageSchema.parse(await request(`bookmarks/?${params(query)}`)),
    save: async (id) =>
      result.parse(
        (await request(`bookmarks/${encodeURIComponent(id)}`, { method: "PUT", body: {} })).data,
      ),
    remove: async (id) =>
      result.parse(
        (await request(`bookmarks/${encodeURIComponent(id)}`, { method: "DELETE", body: {} })).data,
      ),
  };
}
/** Administrator client for reviewed job translations. */
export function createCatalogTranslationClient(
  fetcher: typeof fetch = fetch,
): CatalogTranslationClient {
  const request = createBrowserTransport(fetcher);
  const path = (id: string) => `admin/catalog/jobs/${encodeURIComponent(id)}/translations`;
  return {
    async translate(id, input) {
      await request(path(id), { method: "POST", body: input });
    },
    async removeTranslation(id, input) {
      await request(`${path(id)}/remove`, { method: "POST", body: input });
    },
  };
}
export function createEmployerPostingClient(fetcher: typeof fetch = fetch): EmployerPostingClient {
  const request = createBrowserTransport(fetcher);
  const path = (id: string) => `admin/catalog/employer-checks/${encodeURIComponent(id)}`;
  const result = employerCheckAdminSchema.nullable();
  return {
    read: async (id) => result.parse((await request(path(id))).data),
    save: async (id, jobId, url) =>
      result.parse((await request(path(id), { method: "PATCH", body: { jobId, url } })).data),
  };
}

export function createSourceReportClient(fetcher: typeof fetch = fetch): SourceReportClient {
  const request = createBrowserTransport(fetcher);
  return {
    report: async (jobId, sourceId, reason) =>
      sourceReportReceipt.parse(
        (
          await request(`jobs/${encodeURIComponent(jobId)}/reports`, {
            method: "POST",
            body: { sourceId, reason },
          })
        ).data,
      ),
  };
}
export function createSourceReportAdminClient(
  fetcher: typeof fetch = fetch,
): SourceReportAdminClient {
  const request = createBrowserTransport(fetcher);
  const path = "admin/catalog/source-reports";
  return {
    list: async () => sourceReportQueue.parse((await request(path)).data),
    review: async (input) =>
      z.boolean().parse((await request(path, { method: "PATCH", body: input })).data),
  };
}

export async function checkOpeningAvailability(id: string, version: string, source: string) {
  const query = new URLSearchParams({ version, source });
  const response = await createBrowserTransport()(
    `jobs/${encodeURIComponent(id)}/availability/?${query}`,
    { signal: AbortSignal.timeout(12000) },
  );
  return openingAvailabilitySchema.parse(response.data);
}
