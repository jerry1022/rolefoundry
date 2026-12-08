import { z } from "zod";
import { ApplicationError } from "../platform/errors";
import { startSchema, saveSchema, practiceUpdateSchema, type InterviewSession } from "./model";
import { buildReport, interviewCourseSkills } from "./report";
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
  async report(
    id: string,
    owner: string,
    signal: AbortSignal,
    creditMode?: "sandbox" | "live",
  ): Promise<InterviewSession> {
    if (!this.enabled())
      throw new ApplicationError(
        "RF_NOT_CONFIGURED",
        503,
        "This service is not configured for this deployment.",
      );
    const sessionId = z.uuid().parse(id);
    const claim = creditMode
      ? await this.store.claim(sessionId, owner, creditMode)
      : await this.store.claim(sessionId, owner);
    if ("completed" in claim) return this.store.find(id);
    const { session, taskId, token } = claim;
    let settled = false;
    try {
      const result = await this.analyzer.analyze(session, owner, taskId, signal);
      let report: InterviewSession["report"] = null;
      if (result.feedback && result.provider && result.model) {
        const skills = interviewCourseSkills(session, result.feedback);
        // Catalog enrichment can fail independently after feedback has been generated.
        const resources = await this.courses.list(skills, signal).catch(() => ({
          courses: [],
          coverage: "unavailable" as const,
        }));
        report = buildReport(
          session,
          result.feedback,
          resources.courses,
          result.provider,
          result.model,
          new Date().toISOString(),
          resources.coverage,
        );
      }
      settled = await this.store.settle(id, owner, token, report, result.metadata, result.code);
      if (!settled) throw unavailable();
      return this.store.find(id);
    } finally {
      if (!settled)
        await this.store.settle(id, owner, token, null, null, "RF_UNAVAILABLE").catch(() => {});
    }
  }
}
