import {
  AccountDeletionHandler,
  LateDeletionJanitor,
} from "../../../src/modules/account-deletion/handler";
import {
  SupabaseDeletionExecution,
  SupabaseLateDeletionStore,
} from "../../../src/modules/account-deletion/adapters/supabase";
import { SupabaseDeletionDirectory } from "../../../src/modules/account-deletion/adapters/directory";
import { SupabaseDeletionFiles } from "../../../src/modules/account-deletion/adapters/storage";
import {
  AccountExportHandler,
  AccountExportJanitor,
} from "../../../src/modules/account-data/handler";
import {
  SupabaseAccountExportExecution,
  SupabaseAccountExportCleanup,
} from "../../../src/modules/account-data/adapters/supabase";
import { SupabaseAccountArchiveStorage } from "../../../src/modules/account-data/adapters/storage";
import { ZipAccountArchive } from "../../../src/modules/account-data/adapters/archive";
import { InvalidationDispatcher } from "../../../src/modules/invalidation/dispatcher";
import { SupabaseInvalidationStore } from "../../../src/modules/invalidation/adapters/supabase";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { WorkerPresence } from "../../../src/modules/tasks/presence";
import { SupabaseWorkerPresenceStore } from "../../../src/modules/tasks/adapters/presence";
import type { TaskHandler } from "../../../src/modules/tasks/ports";
import type { TaskKind } from "../../../src/modules/tasks/model";
import { TaskWorker } from "../../../src/modules/tasks/worker";
import { declareTaskResources } from "../../../src/modules/tasks/resources";
import { SupabaseTaskQueue } from "../../../src/modules/tasks/adapters/supabase";
import { SupabaseAssessmentGrader } from "../../../src/modules/assessment/adapters/supabase";
import { MatchingHandler } from "../../../src/modules/matching/handler";
import { semanticStage } from "../../../src/modules/matching/adapters/semantic";
import { gatewayRuntimeFromEnvironment } from "../../../src/modules/gateway/adapters/runtime";
import { wordingStage } from "../../../src/modules/resume/adapters/wording";
import { sweepAnalyses } from "../../../src/modules/gateway/adapters/identity-lifecycle";
import { SupabaseMatchingExecutionStore } from "../../../src/modules/matching/adapters/supabase";
import { LearningHandler } from "../../../src/modules/learning/handler";
import { SupabaseLearningExecutionStore } from "../../../src/modules/learning/adapters/supabase";
import { RuleLearningGapAnalyzer } from "../../../src/modules/learning/adapters/matching";
import { IsolatedResumeProcessor } from "../../../src/modules/resume/adapters/isolated-process";
import { ConfirmedFactOrderReviser } from "../../../src/modules/resume/adapters/rules";
import {
  SupabaseResumeParseStore,
  SupabaseResumeRevisionStore,
  SupabaseResumeExportStore,
  SupabaseResumeCleanupRepository,
} from "../../../src/modules/resume/adapters/execution";
import {
  SupabaseResumeStorage,
  Sha256ResumeDigest,
} from "../../../src/modules/resume/adapters/storage";
import {
  ResumeParseHandler,
  ResumeRevisionHandler,
  ResumeExportHandler,
} from "../../../src/modules/resume/handler";
import { ResumeStorageJanitor } from "../../../src/modules/resume/cleanup";
import { FeedImportHandler, FeedScheduler } from "../../../src/modules/ingestion/feed-handler";
import { SafeFeedReader } from "../../../src/modules/ingestion/adapters/safe-feed";
import { deploymentFeedRegistry } from "../../../src/modules/ingestion/adapters/feed-config";
import { SupabaseFeedExecutionStore } from "../../../src/modules/ingestion/adapters/feed-store";
import { ImportHandler } from "../../../src/modules/ingestion/handler";
import {
  Sha256ImportKey,
  Sha256ImportDigest,
} from "../../../src/modules/ingestion/adapters/identity";
import { SupabaseImportExecutionStore } from "../../../src/modules/ingestion/adapters/supabase";
import { notificationDelivery } from "../../../src/modules/notifications/adapters/delivery";
import { refreshDirectPages } from "../../../src/modules/jobs/adapters/direct-page";
import { runEmployerCheck } from "../../../src/modules/jobs/adapters/employer-check";
import { accessInvitationDelivery } from "../../../src/modules/identity/access-requests-delivery";
import { readCourseLinkPolicies } from "../../../src/modules/course-links/config";
import { CourseLinkChecker } from "../../../src/modules/course-links/service";
import { SafeCourseLinkProbe } from "../../../src/modules/course-links/adapters/head";
import { SupabaseCourseLinkStore } from "../../../src/modules/course-links/adapters/supabase";
import type { CourseLinkProbe } from "../../../src/modules/course-links/ports";
export interface WorkerRunOptions {
  signal?: AbortSignal;
  once?: boolean;
  drain?: boolean;
  catalogOnly?: boolean;
  runMilliseconds?: number;
  workerId?: string;
  documentRoot?: string;
  /** Trusted composition/test port; HTTP callers cannot supply a probe or policy. */
  courseLinkProbe?: CourseLinkProbe;
}
function fullWorkerServices(client: SupabaseClient, documentRoot?: string) {
  const resumeProcessor = new IsolatedResumeProcessor(undefined, documentRoot),
    resumeStorage = new SupabaseResumeStorage(client),
    resumeDigest = new Sha256ResumeDigest();
  const resumeJanitor = new ResumeStorageJanitor(
    new SupabaseResumeCleanupRepository(client),
    resumeStorage,
  );
  const accountStorage = new SupabaseAccountArchiveStorage(client),
    accountJanitor = new AccountExportJanitor(
      new SupabaseAccountExportCleanup(client),
      accountStorage,
    );
  const deletionJanitor = new LateDeletionJanitor(
    new SupabaseLateDeletionStore(client),
    new SupabaseDeletionFiles(client),
  );
  const matchingStore = new SupabaseMatchingExecutionStore(client);
  const revisionStore = new SupabaseResumeRevisionStore(client);
  // One gateway for every purpose so per-adapter concurrency is shared; invalid policy fails startup.
  const gatewayRuntime = gatewayRuntimeFromEnvironment(client);
  const handlers = {
    "account.delete": new AccountDeletionHandler(
      new SupabaseDeletionExecution(client),
      new SupabaseDeletionDirectory(client),
      new SupabaseDeletionFiles(client),
    ),
    "account.export": new AccountExportHandler(
      new SupabaseAccountExportExecution(client),
      accountStorage,
      new ZipAccountArchive(),
    ),
    "resume.parse": new ResumeParseHandler(
      new SupabaseResumeParseStore(client, resumeStorage, resumeDigest),
      resumeProcessor,
    ),
    "resume.revise": new ResumeRevisionHandler(
      revisionStore,
      new ConfirmedFactOrderReviser(),
      wordingStage(client, revisionStore, gatewayRuntime),
    ),
    "resume.export": new ResumeExportHandler(
      new SupabaseResumeExportStore(client, resumeStorage, resumeDigest),
      resumeProcessor,
      resumeProcessor,
    ),
    "assessment.grade": new SupabaseAssessmentGrader(client),
    "matches.refresh": new MatchingHandler(
      matchingStore,
      semanticStage(client, matchingStore, gatewayRuntime),
    ),
    "learning.plan": new LearningHandler(
      new SupabaseLearningExecutionStore(client),
      new RuleLearningGapAnalyzer(),
    ),
  } satisfies Partial<Record<TaskKind, TaskHandler>>;
  return {
    handlers,
    resumeJanitor,
    accountJanitor,
    deletionJanitor,
    notifications: notificationDelivery(client),
    accessInvitations: accessInvitationDelivery(client),
    invalidationDispatcher: new InvalidationDispatcher(new SupabaseInvalidationStore(client)),
  };
}

/** Shared composition root; callers own process signals and exit status. */
export async function runWorker(options: WorkerRunOptions = {}) {
  const config = z
    .object({
      url: z.url(),
      key: z.string().min(1),
      seconds: z.coerce.number().int().min(5).max(300),
      concurrency: z.coerce.number().int().min(1).max(8),
      documents: z.coerce.number().int().min(0).max(8),
      fetches: z.coerce.number().int().min(0).max(8),
      general: z.coerce.number().int().min(0).max(8),
      runMilliseconds: z.coerce.number().int().min(5000).max(600000).optional(),
    })
    .safeParse({
      url: process.env.SUPABASE_URL,
      key: process.env.SUPABASE_SERVICE_ROLE_KEY,
      seconds: process.env.WORKER_LEASE_SECONDS || 30,
      concurrency: process.env.WORKER_CONCURRENCY || 2,
      documents: process.env.WORKER_DOCUMENT_CONCURRENCY || 1,
      fetches: process.env.WORKER_FETCH_CONCURRENCY || 1,
      general: process.env.WORKER_GENERAL_CONCURRENCY || process.env.WORKER_CONCURRENCY || 2,
      runMilliseconds: process.env.WORKER_RUN_MILLISECONDS,
    });
  if (!config.success)
    throw new Error("Worker configuration is missing or invalid; no credentials are printed.");
  const target = new URL(config.data.url);
  if (
    target.protocol !== "https:" &&
    !(target.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(target.hostname))
  )
    throw new Error("Worker URL must use HTTPS except for loopback.");
  const client = createClient(config.data.url, config.data.key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          signal: AbortSignal.any([
            ...(init?.signal ? [init.signal] : []),
            AbortSignal.timeout(10_000),
          ]),
        }),
    },
  });
  let courseLinks: CourseLinkChecker | undefined;
  try {
    const policies = options.catalogOnly
      ? []
      : readCourseLinkPolicies(process.env.ROLEFOUNDRY_COURSE_LINK_SOURCES);
    if (policies.length)
      courseLinks = new CourseLinkChecker(
        new SupabaseCourseLinkStore(client),
        options.courseLinkProbe ?? new SafeCourseLinkProbe(),
        policies,
      );
  } catch {
    console.error(
      JSON.stringify({ event: "course_links.policy_invalid", code: "RF_INVALID_INPUT" }),
    );
  }
  let nextEmployerCheckAt = 0,
    nextDirectPageAt = 0,
    nextCourseLinkAt = 0,
    courseChecks = 0;
  const controller = new AbortController();
  const full = options.catalogOnly ? null : fullWorkerServices(client, options.documentRoot);

  const feedRegistry = deploymentFeedRegistry(),
    feedStore = new SupabaseFeedExecutionStore(client),
    feedScheduler = new FeedScheduler(feedStore, feedRegistry);
  let nextFeedScheduleAt = 0;
  let nextAnalysisSweepAt = 0;
  let nextNotificationAt = 0;
  let nextAccessInvitationAt = 0;
  const handlers = {
    "catalog.fetch": new FeedImportHandler(
      feedStore,
      feedRegistry,
      new SafeFeedReader(),
      new Sha256ImportDigest(),
    ),
    "catalog.import": new ImportHandler(
      new SupabaseImportExecutionStore(client),
      new Sha256ImportKey(),
    ),
    ...full?.handlers,
  } satisfies Partial<Record<TaskKind, TaskHandler>>;
  const resourceLimits = {
    documents: options.catalogOnly ? 0 : config.data.documents,
    fetch: config.data.fetches,
    general: config.data.general,
  };
  const declaration = declareTaskResources(Object.keys(handlers) as TaskKind[], resourceLimits);
  const workerId = options.workerId ?? crypto.randomUUID(),
    presence = new WorkerPresence(
      new SupabaseWorkerPresenceStore(client),
      {
        id: workerId,
        kinds: declaration.kinds,
        leaseSeconds: config.data.seconds,
        concurrency: config.data.concurrency,
      },
      () =>
        console.error(
          JSON.stringify({ event: "worker.presence_unavailable", code: "RF_UNAVAILABLE" }),
        ),
    );
  const worker = new TaskWorker(new SupabaseTaskQueue(client), handlers, {
    workerId,
    leaseSeconds: config.data.seconds,
    concurrency: config.data.concurrency,
    resourceLimits,
    log: (event) => console.log(JSON.stringify(event)),
  });
  console.log(
    JSON.stringify({
      event: "worker.resources",
      scope: options.catalogOnly ? "catalog" : "all",
      total: config.data.concurrency,
      documents: resourceLimits.documents,
      fetch: config.data.fetches,
      general: config.data.general,
    }),
  );
  const once = options.once === true,
    drain = options.drain === true;
  const milliseconds = options.runMilliseconds ?? config.data.runMilliseconds;
  if (
    milliseconds !== undefined &&
    (!Number.isInteger(milliseconds) || milliseconds < 5000 || milliseconds > 600000)
  )
    throw new Error("Worker runtime bound is invalid.");
  const externalAbort = () => controller.abort(options.signal?.reason);
  options.signal?.addEventListener("abort", externalAbort, { once: true });
  if (options.signal?.aborted) externalAbort();
  let failed = false;
  let batches = 0;
  const draining = () => void presence.report("draining");
  controller.signal.addEventListener("abort", draining, { once: true });
  if (controller.signal.aborted) draining();
  await presence.report(declaration.state);
  const presenceTimer = setInterval(() => void presence.report(declaration.state), 10000);
  // Hosted scheduled runs drain normally on the same path as SIGTERM.
  const runtimeTimer = milliseconds
    ? setTimeout(() => controller.abort(), milliseconds)
    : undefined;
  try {
    while (!controller.signal.aborted) {
      let accessMailProcessed = 0;
      try {
        if (full) {
          if (Date.now() >= nextAccessInvitationAt) {
            nextAccessInvitationAt = Date.now() + 60000;
            try {
              const processed = await full.accessInvitations.tick(controller.signal);
              accessMailProcessed = processed;
              if (processed) nextAccessInvitationAt = Date.now() + (drain ? 0 : 1000);
              if (processed)
                console.log(JSON.stringify({ event: "access_invitation.processed", processed }));
            } catch {
              if (!controller.signal.aborted)
                console.error(
                  JSON.stringify({
                    event: "access_invitation.unavailable",
                    code: "RF_UNAVAILABLE",
                  }),
                );
            }
          }
          if (full.notifications && Date.now() >= nextNotificationAt) {
            nextNotificationAt = Date.now() + 60000;
            try {
              const processed = await full.notifications.tick(controller.signal);
              if (processed) nextNotificationAt = Date.now() + 1000;
              if (processed)
                console.log(JSON.stringify({ event: "notification.processed", processed }));
            } catch {
              console.error(
                JSON.stringify({ event: "notification.unavailable", code: "RF_UNAVAILABLE" }),
              );
            }
          }
          try {
            const result = await full.invalidationDispatcher.tick(controller.signal);
            if (result.completed || result.canceled)
              console.log(JSON.stringify({ event: "invalidation.dispatched", ...result }));
          } catch {
            if (!controller.signal.aborted)
              console.error(
                JSON.stringify({ event: "invalidation.unavailable", code: "RF_UNAVAILABLE" }),
              );
          }
        }
        if (Date.now() >= nextFeedScheduleAt) {
          nextFeedScheduleAt = Date.now() + 60000;
          try {
            const queued = await feedScheduler.tick(controller.signal);
            if (queued) console.log(JSON.stringify({ event: "feed.scheduled", queued }));
          } catch (error) {
            if (!controller.signal.aborted) {
              console.error(
                JSON.stringify({ event: "feed.schedule_unavailable", code: "RF_UNAVAILABLE" }),
              );
              if (options.catalogOnly) throw error;
            }
          }
        }
        if (full) {
          if (Date.now() >= nextAnalysisSweepAt) {
            nextAnalysisSweepAt = Date.now() + 300000;
            try {
              const reclaimed = await sweepAnalyses(client, controller.signal);
              if (reclaimed) console.log(JSON.stringify({ event: "analysis.swept", reclaimed }));
            } catch {
              if (!controller.signal.aborted)
                console.error(
                  JSON.stringify({ event: "analysis.sweep_unavailable", code: "RF_UNAVAILABLE" }),
                );
            }
          }
          try {
            const removed = await full.resumeJanitor.tick(controller.signal);
            if (removed) console.log(JSON.stringify({ event: "resume.cleanup", removed }));
          } catch {
            if (!controller.signal.aborted)
              console.error(
                JSON.stringify({ event: "resume.cleanup_unavailable", code: "RF_UNAVAILABLE" }),
              );
          }
          try {
            await full.accountJanitor.tick(controller.signal);
          } catch {
            if (!controller.signal.aborted)
              console.error(
                JSON.stringify({ event: "account.cleanup_unavailable", code: "RF_UNAVAILABLE" }),
              );
          }
          try {
            await full.deletionJanitor.tick(controller.signal);
          } catch {
            if (!controller.signal.aborted)
              console.error(
                JSON.stringify({
                  event: "account.erasure_cleanup_unavailable",
                  code: "RF_UNAVAILABLE",
                }),
              );
          }
        }
        const count = await worker.tick(controller.signal);
        batches++;
        if (count === 0 && Date.now() >= nextEmployerCheckAt && !controller.signal.aborted) {
          nextEmployerCheckAt = Date.now() + 60000;
          try {
            const completed = await runEmployerCheck(client, controller.signal);
            if (completed)
              console.log(JSON.stringify({ event: "employer_postings.observed", completed }));
          } catch {
            if (!controller.signal.aborted)
              console.error(
                JSON.stringify({ event: "employer_postings.unavailable", code: "RF_UNAVAILABLE" }),
              );
          }
        }
        // Task work has priority. One sequential probe on idle ticks uses the same request deadline.
        if (
          count === 0 &&
          courseLinks &&
          Date.now() >= nextCourseLinkAt &&
          !controller.signal.aborted
        ) {
          nextCourseLinkAt = Date.now() + 60000;
          try {
            const completed = await courseLinks.tick(controller.signal);
            courseChecks += completed;
            if (completed)
              console.log(JSON.stringify({ event: "course_links.observed", completed }));
          } catch {
            if (!controller.signal.aborted)
              console.error(
                JSON.stringify({ event: "course_links.unavailable", code: "RF_UNAVAILABLE" }),
              );
          }
        }
        if (full && count === 0 && Date.now() >= nextDirectPageAt && !controller.signal.aborted) {
          nextDirectPageAt = Date.now() + 300000;
          try {
            const confirmed = await refreshDirectPages(client, controller.signal);
            if (confirmed)
              console.log(JSON.stringify({ event: "direct_pages.confirmed", confirmed }));
          } catch {
            if (!controller.signal.aborted)
              console.error(
                JSON.stringify({ event: "direct_pages.unavailable", code: "RF_UNAVAILABLE" }),
              );
          }
        }
        if (once || (drain && ((count === 0 && accessMailProcessed === 0) || batches >= 100)))
          break;
        if (!count)
          await new Promise<void>((resolve) => {
            const done = () => {
              clearTimeout(timer);
              controller.signal.removeEventListener("abort", done);
              resolve();
            };
            const timer = setTimeout(done, 1000);
            controller.signal.addEventListener("abort", done, { once: true });
          });
      } catch {
        console.error(JSON.stringify({ event: "worker.unavailable", code: "RF_UNAVAILABLE" }));
        if (once || drain) {
          failed = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
  } finally {
    clearTimeout(runtimeTimer);
    clearInterval(presenceTimer);
    controller.signal.removeEventListener("abort", draining);
    options.signal?.removeEventListener("abort", externalAbort);
    await presence.report("stopped");
  }
  console.log(JSON.stringify({ event: "worker.stopped" }));

  return { workerId, batches, failed, courseChecks };
}
