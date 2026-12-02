import "server-only";
import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { ApplicationError } from "../../platform/errors";
import { TaskWorker } from "../../tasks/worker";
import { SupabaseTaskQueue } from "../../tasks/adapters/supabase";
import { WorkerPresence } from "../../tasks/presence";
import { SupabaseWorkerPresenceStore } from "../../tasks/adapters/presence";
import { FeedImportHandler, FeedScheduler } from "../feed-handler";
import { ImportHandler } from "../handler";
import { deploymentFeedRegistry } from "./feed-config";
import { SafeFeedReader } from "./safe-feed";
import { SupabaseFeedExecutionStore } from "./feed-store";
import { SupabaseImportExecutionStore } from "./supabase";
import { Sha256ImportKey, Sha256ImportDigest } from "./identity";

export function requireCrawlerSecret(request: Request, secret: string | undefined) {
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret ?? ""}`);
  if (
    !secret ||
    secret.length < 32 ||
    supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  )
    throw new ApplicationError("RF_FORBIDDEN", 403, "The resource is unavailable.");
}

/** Bounded Vercel invocation; only catalog fetch/import leases can be acquired. */
export async function runScheduledCrawler(request: Request) {
  requireCrawlerSecret(request, process.env.CRON_SECRET);
  const registry = deploymentFeedRegistry();
  const configuredFeeds = registry.list().length;
  if (!configuredFeeds)
    return { configuredFeeds: 0, scheduled: 0, processed: 0, status: "no-sources" };
  const url = process.env.SUPABASE_URL,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || new URL(url).protocol !== "https:")
    throw new ApplicationError(
      "RF_NOT_CONFIGURED",
      503,
      "This service is not configured for this deployment.",
    );
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(240000)]);
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          signal: AbortSignal.any([
            ...(init?.signal ? [init.signal] : []),
            AbortSignal.timeout(10000),
          ]),
        }),
    },
  });
  const store = new SupabaseFeedExecutionStore(client);
  const workerId = crypto.randomUUID();
  const presence = new WorkerPresence(
    new SupabaseWorkerPresenceStore(client),
    { id: workerId, kinds: ["catalog.fetch", "catalog.import"], leaseSeconds: 60, concurrency: 2 },
    () => {},
  );
  const worker = new TaskWorker(
    new SupabaseTaskQueue(client),
    {
      "catalog.fetch": new FeedImportHandler(
        store,
        registry,
        new SafeFeedReader(),
        new Sha256ImportDigest(),
      ),
      "catalog.import": new ImportHandler(
        new SupabaseImportExecutionStore(client),
        new Sha256ImportKey(),
      ),
    },
    {
      workerId,
      leaseSeconds: 60,
      concurrency: 2,
      executionTimeoutMs: 60000,
      resourceLimits: { documents: 0, fetch: 1, general: 1 },
    },
  );
  let processed = 0;
  await presence.report("active");
  const heartbeat = setInterval(() => void presence.report("active"), 10000);
  try {
    const scheduled = await new FeedScheduler(store, registry).tick(signal);
    for (let batch = 0; batch < 20 && !signal.aborted; batch++) {
      const count = await worker.tick(signal);
      processed += count;
      if (!count) break;
    }
    return {
      configuredFeeds,
      scheduled,
      processed,
      status: signal.aborted ? "time-limited" : "completed",
    };
  } finally {
    clearInterval(heartbeat);
    await presence.report("stopped");
  }
}
