import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { safeDatabaseError } from "../../platform/database-errors";
import { databaseError } from "../../identity/core";
import { reportSchema, sessionSchema } from "../model";
import type { InterviewRepository, InterviewCourses, InterviewAnalyzer } from "../ports";
import type { GatewayRuntime } from "../../gateway/adapters/runtime";
import { interviewSpec, reportRequest } from "../report";
import { SupabaseCourseCatalog } from "../../learning/adapters/supabase";
async function rpc(client: SupabaseClient, name: string, input: Record<string, unknown> = {}) {
  const { data, error } = await client.rpc(name, input);
  if (error) {
    if (/^RF_(CONSENT|QUOTA)/.test(error.message)) throw databaseError(error);
    throw safeDatabaseError(error);
  }
  return data;
}
export class SupabaseInterviewRepository implements InterviewRepository {
  constructor(
    private readonly client: SupabaseClient,
    private readonly privileged: SupabaseClient,
  ) {}
  async list() {
    return z
      .array(sessionSchema)
      .max(50)
      .parse(await rpc(this.client, "interview_list"));
  }
  async find(id: string) {
    return sessionSchema.parse(await rpc(this.client, "interview_find", { p_id: id }));
  }
  async create(input: Parameters<InterviewRepository["create"]>[0], key: string) {
    return sessionSchema.parse(
      await rpc(this.client, "interview_create", { p_input: input, p_key: key }),
    );
  }
  async save(id: string, input: Parameters<InterviewRepository["save"]>[1]) {
    return sessionSchema.parse(
      await rpc(this.client, "interview_save", {
        p_id: id,
        p_revision: input.expectedRevision,
        p_answers: input.answers,
      }),
    );
  }
  async practice(id: string, input: Parameters<InterviewRepository["practice"]>[1]) {
    return sessionSchema.parse(
      await rpc(this.client, "interview_practice", { p_id: id, p_input: input }),
    );
  }
  async seal(id: string, revision: number) {
    return sessionSchema.parse(
      await rpc(this.client, "interview_seal", { p_id: id, p_revision: revision }),
    );
  }
  async delete(id: string) {
    await rpc(this.client, "interview_delete", { p_id: id });
  }
  async claim(id: string, owner: string, creditMode?: "sandbox" | "live") {
    const caller = { p_id: id, p_owner: owner };
    return z
      .union([
        z.object({ completed: z.literal(true) }),
        z.object({ session: sessionSchema, taskId: z.uuid(), token: z.uuid() }),
      ])
      .parse(
        creditMode
          ? await rpc(this.privileged, "interview_claim_with_funding", {
              ...caller,
              p_test: creditMode === "sandbox",
            })
          : await rpc(this.privileged, "interview_claim", caller),
      );
  }
  async settle(
    id: string,
    owner: string,
    token: string,
    report: Parameters<InterviewRepository["settle"]>[3],
    metadata: unknown,
    code: string | null,
  ) {
    return z.boolean().parse(
      await rpc(this.privileged, "interview_settle", {
        p_id: id,
        p_owner: owner,
        p_token: token,
        p_report: report ? reportSchema.parse(report) : null,
        p_metadata: metadata,
        p_code: code,
      }),
    );
  }
}
export class PublishedInterviewCourses implements InterviewCourses {
  constructor(private readonly client: SupabaseClient) {}
  async list(skills: readonly string[], signal: AbortSignal): ReturnType<InterviewCourses["list"]> {
    const catalog = new SupabaseCourseCatalog(this.client);
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(4_000)]);
    const uniqueSkills = [...new Set(skills)];
    const results = await Promise.allSettled(
      uniqueSkills.map(async (skill) => {
        const courses: Awaited<ReturnType<SupabaseCourseCatalog["list"]>>["data"] = [];
        let cursor: string | undefined;
        for (let index = 0; index < 5; index++) {
          deadline.throwIfAborted();
          const page = await catalog.list({ skill, ...(cursor ? { cursor } : {}) }, deadline);
          courses.push(...page.data);
          if (!page.nextCursor) return { courses, complete: true };
          cursor = page.nextCursor;
        }
        return { courses, complete: false };
      }),
    );
    signal.throwIfAborted();

    const responses = results.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    );
    const courses = new Map<string, (typeof responses)[number]["courses"][number]>();
    for (const response of responses) {
      for (const candidate of response.courses) {
        const previous = courses.get(candidate.id);
        if (!previous || candidate.version > previous.version) courses.set(candidate.id, candidate);
      }
    }
    const coverage =
      responses.length === results.length && responses.every((answer) => answer.complete)
        ? "complete"
        : responses.length === 0
          ? "unavailable"
          : "limited";
    return { courses: [...courses.values()], coverage };
  }
}
export class GatewayInterviewAnalyzer implements InterviewAnalyzer {
  constructor(private readonly runtime: GatewayRuntime) {}
  enabled() {
    return this.runtime.enabled("interview.report");
  }
  async analyze(
    session: Parameters<InterviewAnalyzer["analyze"]>[0],
    owner: string,
    taskId: string,
    signal: AbortSignal,
  ) {
    const result = await this.runtime.gateway!.execute(
      reportRequest(session, owner, taskId),
      interviewSpec,
      signal,
    );
    const { output, ...metadata } = result;
    return {
      feedback: output,
      provider: result.provider,
      model: result.model,
      code: result.code,
      metadata,
    };
  }
}
