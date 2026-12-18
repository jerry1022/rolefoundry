import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  employerPostingSchema,
  parseEmployerPosting,
  type EmployerPosting,
} from "../employer-posting";

const claimSchema = z.object({ id: z.uuid(), token: z.uuid(), posting: employerPostingSchema });
type Observation = "listed" | "not-listed" | "unavailable";
// Ashby returns the full board, including job descriptions, for a single posting check.
const ashbyBoardBytes = 24 * 1024 * 1024;
const directPostingBytes = 1024 * 1024;

function apiUrl({ provider, board, postingId }: EmployerPosting) {
  switch (provider) {
    case "greenhouse":
      return `https://boards-api.greenhouse.io/v1/boards/${board}/jobs/${postingId}`;
    case "ashby":
      return `https://api.ashbyhq.com/posting-api/job-board/${board}`;
    case "lever":
      return `https://api.lever.co/v0/postings/${board}/${postingId}?mode=json`;
    case "lever-eu":
      return `https://api.eu.lever.co/v0/postings/${board}/${postingId}?mode=json`;
  }
}

async function jsonWithin(response: Response, maximum: number) {
  const reader = response.body?.getReader();
  if (!reader) throw Error("Empty employer response.");
  try {
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) return JSON.parse(Buffer.concat(chunks, size).toString("utf8")) as unknown;
      size += value.byteLength;
      if (size > maximum) throw Error("Employer response exceeded its size limit.");
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

const ashbyBoard = z.object({
  jobs: z.array(z.object({ jobUrl: z.url(), isListed: z.boolean().optional() })),
});
const directPosting = z.object({ id: z.union([z.string(), z.number().int()]) });

// A board response can answer many independent leases. Never infer absence
// from an unexpected board, a partial response or an ambiguous posting ID.
async function probePostings(
  postings: EmployerPosting[],
  signal: AbortSignal,
  fetcher: typeof fetch,
): Promise<Observation[]> {
  const posting = postings[0];
  if (postings.some((item) => apiUrl(item) !== apiUrl(posting)))
    throw Error("Employer checks must share an endpoint.");
  const unavailable = () => postings.map(() => "unavailable" as const);
  try {
    const response = await fetcher(apiUrl(posting), {
      headers: { Accept: "application/json" },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
    });
    const mediaType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
    if (response.status !== 200 || mediaType !== "application/json") {
      await response.body?.cancel();
      return response.status === 404 && posting.provider !== "ashby"
        ? ["not-listed"]
        : unavailable();
    }
    const data = await jsonWithin(
      response,
      posting.provider === "ashby" ? ashbyBoardBytes : directPostingBytes,
    );
    if (posting.provider !== "ashby") {
      return [
        String(directPosting.parse(data).id) === posting.postingId ? "listed" : "unavailable",
      ];
    }
    const board = ashbyBoard.parse(data);
    const seen = new Map<string, boolean>();
    for (const { jobUrl, isListed } of board.jobs) {
      const item = parseEmployerPosting(jobUrl);
      if (item?.provider !== "ashby" || item.board !== posting.board || seen.has(item.postingId))
        return unavailable();
      seen.set(item.postingId, isListed !== false);
    }
    return postings.map(({ postingId }) => (seen.get(postingId) ? "listed" : "not-listed"));
  } catch {
    return unavailable();
  }
}

export async function probeEmployerPosting(
  candidate: EmployerPosting,
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<Observation> {
  const posting = employerPostingSchema.safeParse(candidate);
  if (!posting.success) return "unavailable";
  return (await probePostings([posting.data], signal, fetcher))[0];
}

const batchSchema = z
  .array(claimSchema)
  .max(100)
  .refine(
    (claims) =>
      claims.length < 2 ||
      claims.every(
        ({ posting }) => posting.provider === "ashby" && posting.board === claims[0].posting.board,
      ),
  );

export async function runEmployerCheck(
  client: SupabaseClient,
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
) {
  const { data, error } = await client.rpc("catalog_employer_claim_batch").abortSignal(signal);
  if (error) throw Error("Employer check lease unavailable.");
  const claims = batchSchema.parse(data);
  if (!claims.length || signal.aborted) return 0;
  const results = await probePostings(
    claims.map(({ posting }) => posting),
    signal,
    fetcher,
  );
  if (signal.aborted) return 0;
  const { data: recorded, error: failure } = await client
    .rpc("catalog_employer_settle_batch", {
      p_results: claims.map(({ id, token }, index) => ({ id, token, status: results[index] })),
    })
    .abortSignal(signal);
  if (failure) throw Error("Employer check result unavailable.");
  return z.number().int().min(0).max(claims.length).parse(recorded);
}
