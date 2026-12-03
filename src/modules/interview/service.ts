import { z } from "zod";
import { ApplicationError } from "../platform/errors";
import { startSchema, saveSchema, practiceUpdateSchema, type InterviewSession } from "./model";
import { buildReport } from "./report";
import type { InterviewRepository, InterviewAnalyzer, InterviewCourses } from "./ports";
const unavailable = () =>
  new ApplicationError("RF_UNAVAILABLE", 503, "The service is temporarily unavailable.");
export class InterviewService {
  constructor(
    private readonly store: InterviewRepository,
    private readonly analyzer: InterviewAnalyzer,
    private readonly courses: InterviewCourses,
  ) {}
  list() {
    return this.store.list();
  }
  find(id: string) {
    return this.store.find(z.uuid().parse(id));
  }
  create(input: unknown, key: string) {
    return this.store.create(startSchema.parse(input), z.string().min(8).max(200).parse(key));
  }
  save(id: string, input: unknown) {
    return this.store.save(z.uuid().parse(id), saveSchema.parse(input));
  }
  practice(id: string, input: unknown) {
    return this.store.practice(z.uuid().parse(id), practiceUpdateSchema.parse(input));
  }
  seal(id: string, revision: number) {
    return this.store.seal(z.uuid().parse(id), z.number().int().positive().parse(revision));
  }
  delete(id: string) {
    return this.store.delete(z.uuid().parse(id));
  }
  enabled() {
    return this.analyzer.enabled();
  }
  async report(id: string, owner: string, signal: AbortSignal): Promise<InterviewSession> {
    if (!this.enabled())
      throw new ApplicationError(
        "RF_NOT_CONFIGURED",
        503,
        "This service is not configured for this deployment.",
      );
    const claim = await this.store.claim(z.uuid().parse(id), owner);
    if ("completed" in claim) return this.store.find(id);
    const { session, taskId, token } = claim;
    let settled = false;
    try {
      // Only published, available, non-demo official resources may enter a report.
      // Missing catalog is explicit: the report can still provide original practice tasks.
      const courses = await this.courses.list();
      const result = await this.analyzer.analyze(session, owner, taskId, signal);
      const report =
        result.feedback && result.provider && result.model
          ? buildReport(
              session,
              result.feedback,
              courses,
              result.provider,
              result.model,
              new Date().toISOString(),
            )
          : null;
      settled = await this.store.settle(id, owner, token, report, result.metadata, result.code);
      if (!settled) throw unavailable();
      return this.store.find(id);
    } finally {
      if (!settled)
        await this.store.settle(id, owner, token, null, null, "RF_UNAVAILABLE").catch(() => {});
    }
  }
}
