import { createHash } from "node:crypto";
import { publicCatalogContext } from "@/modules/jobs/server";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { jobFeedQuery, jobFeedXml } from "@/modules/jobs/feed";

export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "private, no-cache",
  "X-Robots-Tag": "noindex",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

export async function GET(request: Request) {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true")
    return new Response(null, { status: 404, headers });
  const query = jobFeedQuery(new URL(request.url).searchParams);
  if (!query) return new Response("Invalid job filters.", { status: 400, headers });
  try {
    const page = await publicCatalogContext().list(query);
    const body = jobFeedXml(page.data, query, publicSiteOrigin(), Date.now());
    const etag = 'W/"' + createHash("sha256").update(body).digest("hex") + '"';
    const responseHeaders = {
      ...headers,
      "Content-Type": "application/rss+xml; charset=utf-8",
      ETag: etag,
    };
    const known = request.headers
      .get("If-None-Match")
      ?.split(",")
      .map((value) => value.trim());
    if (known?.some((value) => value === "*" || value.replace(/^W\//, "") === etag.slice(2)))
      return new Response(null, { status: 304, headers: responseHeaders });
    return new Response(body, { headers: responseHeaders });
  } catch {
    return new Response("The job feed is temporarily unavailable.", {
      status: 503,
      headers: { ...headers, "Retry-After": "300" },
    });
  }
}
