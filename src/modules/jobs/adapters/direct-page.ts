import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { employerPostingSchema, employerPostingUrl } from "../employer-posting";
import { textWithin } from "./employer-response";

const targetSchema = z
  .object({
    url: z.string(),
    posting: employerPostingSchema,
    title: z.string().trim().min(1),
    company: z.string().trim().min(1),
    location: z.string().trim().min(1),
  })
  .refine(
    ({ posting, url }) =>
      (posting.provider === "greenhouse" || posting.provider === "ashby") &&
      employerPostingUrl(posting) === url,
  );
const claimSchema = z.object({ id: z.uuid(), token: z.uuid() });
type Target = z.infer<typeof targetSchema>;
type Outcome = "confirmed" | "mismatch" | "unavailable";

const greenhouse = z.object({
  state: z.object({
    errors: z.null(),
    loaderData: z.object({
      "routes/$url_token_.jobs_.$job_post_id": z.object({
        jobPostId: z.string(),
        urlToken: z.string(),
        submitPath: z.string(),
        jobPost: z.object({
          title: z.string(),
          company_name: z.string(),
          job_post_location: z.string(),
          content: z.string(),
        }),
      }),
    }),
  }),
});
const ashby = z.object({
  organization: z.object({ name: z.string() }),
  posting: z.object({
    id: z.string(),
    title: z.string(),
    locationName: z.string(),
    isListed: z.boolean(),
    isConfidential: z.boolean(),
  }),
});

// Read only the initial JSON literal. Never execute a page script or follow
// any URL found inside the document. Braces in quoted descriptions are data.
function initialData(html: string, provider: string): unknown {
  const marker =
    provider === "greenhouse"
      ? /<script\b[^>]{0,512}>\s*window\.__remixContext\s*=\s*(?=\{)/g
      : /<script\b[^>]{0,512}>\s*window\.__appData\s*=\s*(?=\{)/g;
  if (!marker.exec(html)) return null;
  const start = marker.lastIndex;
  if (marker.exec(html)) return null;
  const end = html.indexOf("</script>", start);
  let depth = 0,
    quoted = false;
  for (let i = start; i < end; i++) {
    const ch = html[i];
    if (quoted && ch === "\\") {
      i++;
      continue;
    }
    if (ch === '"') quoted = !quoted;
    if (quoted) continue;
    if (ch === "{") depth++;
    if (ch === "}" && --depth === 0) {
      if (
        !html
          .slice(i + 1, end)
          .trimStart()
          .startsWith(";")
      )
        return null;
      return JSON.parse(html.slice(start, i + 1));
    }
  }
  return null;
}

const clean = (text: string) => text.trim().replace(/\s+/gu, " ");
function matchesPage({ posting, company, title, location }: Target, html: string) {
  const data = initialData(html, posting.provider);
  if (posting.provider === "ashby") {
    const { organization, posting: record } = ashby.parse(data);
    return (
      record.id === posting.postingId &&
      record.isListed &&
      !record.isConfidential &&
      clean(record.title) === clean(title) &&
      clean(organization.name) === clean(company) &&
      clean(record.locationName) === clean(location)
    );
  }
  const route = greenhouse.parse(data).state.loaderData["routes/$url_token_.jobs_.$job_post_id"];
  const job = route.jobPost;
  const path = "/" + posting.board + "/jobs/" + posting.postingId;
  const form = html
    .match(/<form\b[^>]{1,2048}>/g)
    ?.some(
      (tag) => tag.includes(' id="application-form"') && tag.includes(' action="' + path + '"'),
    );
  if (
    !form ||
    route.urlToken !== posting.board ||
    route.jobPostId !== posting.postingId ||
    route.submitPath !== "https://boards.greenhouse.io" + path ||
    clean(job.company_name) !== clean(company) ||
    clean(job.title) !== clean(title)
  )
    return false;
  const place = clean(job.job_post_location),
    expected = clean(location);
  if (place === expected) return true;
  // For a reviewed two-city option the header can show just one of the two.
  // Require the original, complete location phrase to remain in the posting.
  const alternatives = expected.split(" or ");
  return (
    alternatives.length === 2 &&
    alternatives.includes(place) &&
    clean(job.content).includes(expected)
  );
}

export async function checkDirectPage(
  input: unknown,
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<Outcome> {
  const target = targetSchema.safeParse(input);
  if (!target.success || signal.aborted) return "unavailable";
  try {
    const response = await fetcher(employerPostingUrl(target.data.posting), {
      redirect: "error",
      cache: "no-store",
      headers: { Accept: "text/html" },
      signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
    });
    if (
      response.status !== 200 ||
      response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "text/html"
    ) {
      await response.body?.cancel();
      return "unavailable";
    }
    return matchesPage(target.data, await textWithin(response, 1024 * 1024))
      ? "confirmed"
      : "mismatch";
  } catch {
    return "unavailable";
  }
}

// Bound both elapsed time and request count. One lease at a time keeps
// cancelled work independent from the rest of the reviewed links.
export async function refreshDirectPages(
  client: SupabaseClient,
  parent: AbortSignal,
  fetcher: typeof fetch = fetch,
) {
  const signal = AbortSignal.any([parent, AbortSignal.timeout(20000)]);
  let completed = 0;
  for (let i = 0; i < 6 && !signal.aborted; i++) {
    const { data, error } = await client.rpc("catalog_direct_page_claim").abortSignal(signal);
    if (error) throw Error("Direct page claim unavailable.");
    if (!data) break;
    const { id, token } = claimSchema.parse(data);
    const outcome = await checkDirectPage(data, signal, fetcher);
    if (signal.aborted) break;
    const result = await client
      .rpc("catalog_direct_page_settle", {
        p_id: id,
        p_token: token,
        p_outcome: outcome,
      })
      .abortSignal(signal);
    if (result.error) throw Error("Direct page settlement unavailable.");
    if (result.data === true && outcome === "confirmed") completed++;
  }
  return completed;
}
