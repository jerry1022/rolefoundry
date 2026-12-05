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

export async function probeEmployerPosting(
  candidate: EmployerPosting,
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<Observation> {
  try {
    const posting = employerPostingSchema.parse(candidate);
    const response = await fetcher(apiUrl(posting), {
      headers: { Accept: "application/json" },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
    });
    const mediaType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
    if (!response.ok || mediaType !== "application/json") {
      await response.body?.cancel();
      return response.status === 404 && posting.provider !== "ashby" ? "not-listed" : "unavailable";
    }
    const data = await jsonWithin(
      response,
      posting.provider === "ashby" ? ashbyBoardBytes : directPostingBytes,
    );
    if (posting.provider !== "ashby") {
      return String(directPosting.parse(data).id) === posting.postingId ? "listed" : "unavailable";
    }
    const board = ashbyBoard.parse(data);
    return board.jobs.some(({ jobUrl, isListed }) => {
      const item = parseEmployerPosting(jobUrl);
      return (
        isListed !== false &&
        item?.provider === "ashby" &&
        item.board === posting.board &&
        item.postingId === posting.postingId
      );
    })
      ? "listed"
      : "not-listed";
  } catch {
    return "unavailable";
  }
}

export async function runEmployerCheck(
  client: SupabaseClient,
  signal: AbortSignal,
  fetcher?: typeof fetch,
) {
  const { data, error } = await client.rpc("catalog_employer_claim").abortSignal(signal);
  if (error) throw Error("Employer check lease unavailable.");
  if (!data) return 0;
  const claim = claimSchema.parse(data);
  const status = await probeEmployerPosting(claim.posting, signal, fetcher);
  if (signal.aborted) return 0;
  const { data: recorded, error: failure } = await client
    .rpc("catalog_employer_settle", {
      p_id: claim.id,
      p_token: claim.token,
      p_status: status,
    })
    .abortSignal(signal);
  if (failure) throw Error("Employer check result unavailable.");
  return recorded === true ? 1 : 0;
}
