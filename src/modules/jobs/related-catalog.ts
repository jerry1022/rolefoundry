import { ApplicationError } from "../platform/errors";
import { appendCatalogPage, type CatalogSample } from "./catalog-sample";
import type { CatalogClient } from "./ports";

type Outcome = { status: "ready" | "failed" | "changed"; sample: CatalogSample | undefined };

// The cursor belongs to the default catalog order. The API deliberately excludes
// page size from the cursor, so a 20-role resume preview can continue in 50s.
// No personal input or inferred skill is accepted by this function.
export async function expandRelatedCatalog(
  catalog: Pick<CatalogClient, "list">,
  initial: CatalogSample | undefined,
  signal: AbortSignal,
  onProgress: (sample: CatalogSample) => void,
): Promise<Outcome> {
  if (initial && !initial.nextCursor) return { status: "ready", sample: initial };
  let sample = initial;
  do {
    signal.throwIfAborted();
    try {
      const page = await catalog.list(
        { q: "", limit: 50, ...(sample?.nextCursor && { cursor: sample.nextCursor }) },
        AbortSignal.any([signal, AbortSignal.timeout(12000)]),
      );
      signal.throwIfAborted();
      const next = appendCatalogPage(sample, page, Date.now());
      if (!next) return { status: "changed", sample };
      sample = next;
      onProgress(sample);
    } catch (error) {
      signal.throwIfAborted();
      const stale =
        sample?.nextCursor &&
        error instanceof ApplicationError &&
        (error.status === 409 || error.status === 400);
      return { status: stale ? "changed" : "failed", sample };
    }
  } while (sample.nextCursor);
  return { status: "ready", sample };
}
