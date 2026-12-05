import type { Page } from "@playwright/test";
import { evidenceSchema, type PublicEvidenceInput } from "../../src/modules/profile/model";
export const ownerA = "00000000-0000-4000-8000-0000000000a1",
  ownerB = "00000000-0000-4000-8000-0000000000b2";
export function draftEvidence(label: string) {
  return evidenceSchema.parse({
    id: crypto.randomUUID(),
    versionId: crypto.randomUUID(),
    version: 1,
    source: "self-report",
    label,
    context: "Stored context",
    observedAt: "2026-12-01T00:00:00Z",
    createdAt: "2026-12-01T00:00:00Z",
    skills: ["python"],
    claimedLevel: 1,
    url: null,
    sourceRef: null,
    sourceVersion: "owner-v1",
    rubricVersion: null,
    outcome: null,
    reviewState: "unreviewed",
  });
}
export async function profileDraftFixture(page: Page) {
  const state = {
    owner: ownerA,
    revision: 1,
    preferences: {
      name: "Stored name",
      track: "Engineering & data",
      workplaces: ["Remote", "Hybrid"],
      weeklyHours: 5,
    },
    records: [draftEvidence("First example"), draftEvidence("Second example")],
    denied: false,
    failRead: false,
    failSave: false,
    writes: [] as {
      path: string;
      method: string;
      body: Record<string, unknown>;
      owner: string | undefined;
    }[],
  };
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname.replace(/\/$/, "");
    const error = async (status: number) =>
      route.fulfill({
        status,
        json: {
          error: {
            code:
              status === 401
                ? "RF_UNAUTHORIZED"
                : status === 409
                  ? "RF_CONFLICT"
                  : "RF_UNAVAILABLE",
            message:
              status === 409
                ? "Your profile changed during loading. Reload to continue."
                : status === 401
                  ? "Sign in to continue."
                  : "The service is temporarily unavailable.",
          },
        },
      });
    if (path === "/api/v1/skills")
      return route.fulfill({
        json: {
          data: {
            version: 1,
            createdAt: "2026-12-01",
            skills: [
              {
                id: "python",
                nameEn: "Python",
                nameZhTw: "Python",
                description: "Authored",
                status: "active",
                redirectTo: null,
              },
            ],
            aliases: [],
            relations: [],
            trackSkills: [],
          },
        },
      });
    if (state.denied) return error(401);
    const profile = () => ({
      ...state.preferences,
      ownerId: state.owner,
      revision: state.revision,
      updatedAt: null,
    });
    if (req.method() === "GET") {
      if (state.failRead) return error(503);
      if (path === "/api/v1/profile") return route.fulfill({ json: { data: profile() } });
      if (path === "/api/v1/evidence")
        return route.fulfill({
          json: {
            ownerId: state.owner,
            data: state.records,
            nextCursor: null,
            revision: state.revision,
            dictionaryVersion: 1,
          },
        });
      return error(401);
    }
    const body = req.postDataJSON(),
      owner = (await req.allHeaders())["x-rolefoundry-expected-owner"];
    state.writes.push({ path, method: req.method(), body, owner });
    if (owner !== state.owner) return error(401);
    if (state.failSave) return error(503);
    if (body.expectedRevision !== state.revision) return error(409);
    state.revision++;
    if (path === "/api/v1/profile" || path === "/api/v1/profile/import") {
      const p = path.endsWith("/import") ? body.preferences : body;
      state.preferences = {
        name: p.name,
        track: p.track,
        workplaces: p.workplaces,
        weeklyHours: p.weeklyHours,
      };
      return route.fulfill({
        status: path.endsWith("/import") ? 201 : 200,
        json: { data: profile() },
      });
    }
    const id = path.split("/").at(-1),
      existing = state.records.find((r) => r.id === id);
    if (req.method() === "DELETE") {
      state.records = state.records.filter((r) => r.id !== id);
      return route.fulfill({ json: { data: { revision: state.revision } } });
    }
    const input = body.evidence as PublicEvidenceInput;
    const value = evidenceSchema.parse({
      ...draftEvidence(input.label),
      ...input,
      ...(existing ? { id: existing.id, version: existing.version + 1 } : {}),
      url: input.source === "portfolio-reference" ? input.url : null,
      claimedLevel: input.source === "self-report" ? input.claimedLevel : null,
    });
    state.records = existing
      ? state.records.map((r) => (r.id === id ? value : r))
      : [...state.records, value];
    await route.fulfill({
      status: existing ? 200 : 201,
      json: { data: { evidence: value, revision: state.revision } },
    });
  });
  return state;
}
