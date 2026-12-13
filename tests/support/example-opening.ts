import { publishedJobSchema, type PublishedJob } from "../../src/modules/jobs/model";

export function exampleOpening(patch: Partial<PublishedJob> = {}): PublishedJob {
  return publishedJobSchema.parse({
    id: crypto.randomUUID(),
    versionId: crypto.randomUUID(),
    version: 1,
    revision: 1,
    company: "Authored",
    title: "AI engineer",
    track: "Engineering & data",
    specialization: "ai-llm-applications",
    location: "Australia",
    workplace: "Remote",
    level: "Senior",
    salary: null,
    summary: "An authored job used only for tests",
    responsibilities: [],
    requirements: [
      {
        text: "Python required",
        priority: "mandatory",
        skills: ["python"],
        sourceSkills: ["python"],
        skillLabels: { python: "Python" },
      },
    ],
    conditions: { workAuthorization: null, education: null, experienceYears: 3 },
    expiresAt: null,
    publishedAt: "2026-12-01T00:00:00Z",
    dictionaryVersion: 1,
    sourceDictionaryVersion: 1,
    sources: [
      {
        id: crypto.randomUUID(),
        name: "Fixture",
        publisher: "Fixture",
        url: "https://example.com/job",
        rightsSummary: "Authored",
        isDemo: false,
        freshness: "current",
        firstSeenAt: "2026-12-01T00:00:00Z",
        lastSeenAt: "2026-12-01T00:00:00Z",
        lastValidatedAt: null,
      },
    ],
    ...patch,
  });
}
