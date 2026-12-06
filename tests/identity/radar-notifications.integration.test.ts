import { afterAll, beforeAll, expect, it } from "vitest";
import { chromium, expect as webExpect } from "@playwright/test";
import { LocalFixtures } from "../support/local-fixtures";
import { publicationFields } from "../../src/modules/jobs/model";
import { emptyRadarPreferences } from "../../src/modules/outcomes/radar";
import { digestMessage, digestSchema } from "../../src/modules/notifications/model";
import {
  radarDigestMatches,
  radarDigestSnapshot,
} from "../../src/modules/notifications/radar-matches";

let stack: LocalFixtures;
const jobIds: string[] = [];
const company = `Alert fixture-${crypto.randomUUID()}`;
let sourceId: string;
beforeAll(async () => {
  stack = await LocalFixtures.open();
});
afterAll(async () => {
  if (!stack) return;
  await stack.sql.query(
    "delete from public.job_skill_links where requirement_id in (select r.id from public.job_requirements r join public.job_versions v on v.id=r.job_version_id where v.job_id=any($1::uuid[]))",
    [jobIds],
  );
  await stack.sql.query(
    "delete from public.job_requirements where job_version_id in (select id from public.job_versions where job_id=any($1::uuid[]))",
    [jobIds],
  );
  await stack.sql.query("delete from public.job_sources where job_id=any($1::uuid[])", [jobIds]);
  await stack.sql.query("delete from public.job_versions where job_id=any($1::uuid[])", [jobIds]);
  await stack.sql.query("delete from public.jobs where id=any($1::uuid[])", [jobIds]);
  await stack.sql.query("delete from public.companies where name=$1", [company]);
  if (sourceId) await stack.sql.query("delete from public.sources where id=$1", [sourceId]);
  await stack.close();
});

it("matches owner-selected searches and fences changed, stale and canceled digests without SMTP", async () => {
  const owner = await stack.member();
  const stranger = await stack.member();
  const admin = await stack.member(true);
  const source = await stack.request("admin/catalog/sources", admin, "POST", {
    name: company,
    publisher: company,
    authorizationBasis: "Isolated synthetic catalog fixture",
    rightsSummary: "Local test data",
    allowedHosts: ["jobs.test.invalid"],
    permittedFields: publicationFields,
    isDemo: false,
  });
  expect(source.status).toBe(201);
  sourceId = (await source.json()).data.id;
  const publish = async (
    suffix: string,
    location = "Taipei, Taiwan",
    checked = true,
    disclose = true,
    priority: "mandatory" | "preferred" = "mandatory",
  ) => {
    const create = await stack.request("admin/catalog/jobs", admin, "POST", {
      job: {
        canonicalKey: `${company}-${suffix}`,
        company,
        title: `Evaluation engineer ${suffix}`,
        track: "Engineering & data",
        specialization: "ai-llm-applications",
        location,
        workplace: "Remote",
        level: "Mid",
        salary: { min: 80000, max: 120000, currency: "USD", interval: "year" },
        summary: "Authored test only",
        responsibilities: [],
        requirements: [{ text: "Maintain test coverage", priority, skills: ["evaluation"] }],
        conditions: {
          workAuthorization: disclose ? "Applicants must hold local work authorization." : null,
          education: null,
          experienceYears: 2,
        },
        expiresAt: null,
      },
      source: { sourceId, externalId: suffix, url: `https://jobs.test.invalid/alerts/${suffix}` },
    });
    expect(create.status).toBe(201);
    let value = (await create.json()).data;
    jobIds.push(value.id);
    for (const status of ["review", "published"]) {
      const changed = await stack.request(`admin/catalog/jobs/${value.id}/status`, admin, "POST", {
        expectedRevision: value.revision,
        status,
      });
      expect(changed.status).toBe(200);
      value = (await changed.json()).data;
    }
    if (checked)
      await stack.sql.query(
        "update public.job_sources set last_validated_at=clock_timestamp() where job_id=$1",
        [value.id],
      );
    return value.id as string;
  };
  async function confirmEmployer(jobId: string) {
    const link = await stack.sql.query("select id from public.job_sources where job_id=$1", [
      jobId,
    ]);
    const sourceLink = link.rows[0].id;
    const configured = await stack.request(
      `admin/catalog/employer-checks/${sourceLink}`,
      admin,
      "PATCH",
      {
        jobId,
        url: "https://job-boards.greenhouse.io/radar-fixture/jobs/1234",
      },
    );
    expect(configured.status).toBe(200);
    const claim = await stack.privileged.rpc("catalog_employer_claim");
    expect(claim.error).toBeNull();
    expect(claim.data.id).toBe(sourceLink);
    const settled = await stack.privileged.rpc("catalog_employer_settle", {
      p_id: sourceLink,
      p_token: claim.data.token,
      p_status: "listed",
    });
    expect(settled.error).toBeNull();
    expect(settled.data).toBe(true);
  }
  const writeSearch = async (
    revision: number,
    name: string,
    searchId: string | null,
    location: string,
  ) => {
    const response = await stack.request("outcomes/radar", owner, "PATCH", {
      operation: "save-search",
      expectedRevision: revision,
      searchId,
      name,
      preferences: {
        ...emptyRadarPreferences,
        query: company,
        location,
        workplaces: ["Remote"],
        includeUnknown: false,
        minimumSalary: 70000,
        employerConfirmed: true,
        requiredSkill: "evaluation",
        salaryDisclosed: true,
        workAuthorizationStated: true,
      },
    });
    expect(response.status).toBe(200);
    return (await response.json()).data;
  };
  const first = (await writeSearch(0, "Taiwan private search", null, "台灣")).savedSearches[0];
  const duplicate = (await writeSearch(1, "Taipei private search", null, "Taipei"))
    .savedSearches[1];
  const earlier = await publish("earlier");
  const desired = {
    enabled: true,
    locale: "zh-TW",
    followups: false,
    jobChanges: false,
    newJobs: false,
    radarSearchIds: [first.id, duplicate.id],
  };
  const requestSettings = (member: typeof owner, expectedRevision: number, settings = desired) =>
    stack.request("notifications", member, "PATCH", {
      expectedOwnerId: member.id,
      expectedRevision,
      ...settings,
    });
  expect((await requestSettings(stranger, 0)).status).toBe(400);
  expect((await requestSettings(owner, 0, { ...desired, newJobs: true })).status).toBe(400);
  const result = await requestSettings(owner, 0);
  expect(result.status).toBe(200);
  expect((await result.json()).data).toMatchObject({
    radarSearchIds: [first.id, duplicate.id],
    radarSearchOptions: [
      { id: first.id, name: first.name },
      { id: duplicate.id, name: duplicate.name },
    ],
  });
  expect((await requestSettings(owner, 0)).status).toBe(409);
  expect(
    (await (await stack.request("notifications", stranger)).json()).data.radarSearchOptions,
  ).toEqual([]);
  expect((await stranger.client.rpc("notification_radar_snapshot", {})).error).not.toBeNull();
  expect(
    (await stranger.client.rpc("notification_claim_supported", { p_radar: true })).error,
  ).not.toBeNull();

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addCookies(
      owner.cookie.split("; ").map((entry) => {
        const separator = entry.indexOf("=");
        return {
          name: entry.slice(0, separator),
          value: entry.slice(separator + 1),
          url: stack.origin,
          httpOnly: true,
          sameSite: "Lax" as const,
        };
      }),
    );
    const page = await context.newPage();
    await page.goto(`${stack.origin}/workspace/#email-reminders`);
    const panel = page.locator("#email-reminders");
    await webExpect(panel.getByRole("checkbox", { name: first.name, exact: true })).toBeChecked();
    await webExpect(
      panel.getByRole("checkbox", { name: duplicate.name, exact: true }),
    ).toBeChecked();
  } finally {
    await browser.close();
  }

  const otherLocation = await publish("location-conflict", "United States");
  const missingValidation = await publish("unvalidated", "Taipei, Taiwan", false);
  const missingDisclosure = await publish("undisclosed", "Taipei, Taiwan", true, false);
  const sourceOnly = await publish("source-only");
  const matched = await publish("matching");
  const preferredOnly = await publish("preferred-only", "Taipei, Taiwan", true, true, "preferred");
  await confirmEmployer(otherLocation);
  await confirmEmployer(missingValidation);
  await confirmEmployer(missingDisclosure);
  await confirmEmployer(matched);
  await confirmEmployer(preferredOnly);
  const rpc = async (fn: string, args = {}) => {
    const { data, error } = await stack.privileged.rpc(fn, args);
    expect(error).toBeNull();
    return data;
  };
  const scan = async () => {
    const snapshot = radarDigestSnapshot.parse(await rpc("notification_radar_snapshot"));
    const selection = radarDigestMatches(snapshot).find((entry) => entry.ownerId === owner.id);
    expect(selection).toBeDefined();
    const { revision, matches } = selection!;
    await rpc("notification_radar_stage", {
      p_owner: owner.id,
      p_revision: revision,
      p_matches: matches,
    });
    return matches;
  };
  const mixed = radarDigestSnapshot.parse(await rpc("notification_radar_snapshot"));
  const mixedOwner = mixed.owners.find(({ ownerId }) => ownerId === owner.id)!;
  const newerSearch = mixedOwner.searches.find(({ id }) => id === first.id)!;
  newerSearch.preferences = { futureFilter: true };
  expect(
    radarDigestMatches(mixed).find(({ ownerId }) => ownerId === owner.id)?.matches,
  ).toMatchObject([{ jobId: matched, searches: [{ id: duplicate.id }] }]);
  const matches = await scan();
  expect(matches.map(({ jobId }) => jobId)).toEqual([matched]);
  expect(matches[0].searches.map(({ id }) => id).sort()).toEqual([first.id, duplicate.id].sort());
  expect([
    earlier,
    otherLocation,
    missingValidation,
    missingDisclosure,
    sourceOnly,
    preferredOnly,
  ]).not.toContain(matches[0].jobId);
  const preferredCandidate = mixed.jobs.find(({ job }) => job.id === preferredOnly)!;
  expect(
    await rpc("notification_radar_stage", {
      p_owner: owner.id,
      p_revision: mixedOwner.revision,
      p_matches: [
        {
          jobId: preferredOnly,
          versionId: preferredCandidate.job.versionId,
          key: preferredCandidate.key,
          searches: matches[0].searches,
        },
      ],
    }),
  ).toBe(1);
  const rechecked = await stack.sql.query(
    "select public.notification_radar_event_current(e,p) current from public.notification_events e join public.notification_preferences p using (user_id) where e.user_id=$1 and e.subject_id=$2",
    [owner.id, preferredOnly],
  );
  expect(rechecked.rows).toEqual([{ current: false }]);
  await stack.sql.query(
    "delete from public.notification_events where user_id=$1 and subject_id=$2",
    [owner.id, preferredOnly],
  );
  expect(await rpc("notification_prepare")).toBeGreaterThanOrEqual(1);
  expect(await rpc("notification_claim")).toBeNull();
  const claim = await rpc("notification_claim_supported", { p_radar: true });
  expect(claim).not.toBeNull();
  await stack.sql.query(
    "update public.job_employer_checks set checked_at=clock_timestamp()-interval '169 hours' where source_link_id in (select id from public.job_sources where job_id=$1)",
    [matched],
  );
  expect(await rpc("notification_begin", { p_id: claim.id, p_token: claim.token })).toBeNull();

  // Once the last current proof is edited, a previously queued notification is no longer admissible.
  const restoreAndQueue = async () => {
    await stack.sql.query(
      "update public.job_employer_checks set checked_at=clock_timestamp() where source_link_id in (select id from public.job_sources where job_id=$1)",
      [matched],
    );
    await stack.sql.query(
      "update public.notification_preferences set next_digest_at=clock_timestamp(),radar_scanned_at=null where user_id=$1",
      [owner.id],
    );
    await scan();
    await rpc("notification_prepare");
    const next = await rpc("notification_claim_supported", { p_radar: true });
    expect(next).not.toBeNull();
    return next;
  };
  const changedClaim = await restoreAndQueue();
  await writeSearch(2, first.name, first.id, "Japan");
  await writeSearch(3, duplicate.name, duplicate.id, "Europe");
  expect(
    await rpc("notification_begin", { p_id: changedClaim.id, p_token: changedClaim.token }),
  ).toBeNull();
  await writeSearch(4, first.name, first.id, "Taiwan");
  const cancelClaim = await restoreAndQueue();
  expect((await requestSettings(owner, 1, { ...desired, radarSearchIds: [] })).status).toBe(200);
  expect(
    await rpc("notification_begin", { p_id: cancelClaim.id, p_token: cancelClaim.token }),
  ).toBeNull();
  expect((await requestSettings(owner, 2, { ...desired, radarSearchIds: [first.id] })).status).toBe(
    200,
  );
  const newlyPublished = await publish("after-resubscribing");
  await confirmEmployer(newlyPublished);
  await stack.sql.query(
    "update public.notification_preferences set next_digest_at=clock_timestamp() where user_id=$1",
    [owner.id],
  );
  expect((await scan()).map(({ jobId }) => jobId)).toEqual([newlyPublished]);
  await rpc("notification_prepare");
  const final = await rpc("notification_claim_supported", { p_radar: true });
  const digest = digestSchema.parse(
    await rpc("notification_begin", { p_id: final.id, p_token: final.token }),
  );
  expect(digest.counts).toMatchObject({ newJobs: 0, radarMatches: 1 });
  const message = digestMessage(digest, stack.origin).text;
  expect(message).toContain("/radar/#saved-radar-searches");
  expect(message).not.toContain(first.name);
  expect(message).not.toContain(company);
  expect(
    await rpc("notification_settle", {
      p_id: final.id,
      p_token: final.token,
      p_outcome: "accepted",
    }),
  ).toBe(true);
  const legacy = await owner.client.rpc("notification_read");
  expect(legacy.error).toBeNull();
  expect(legacy.data).toMatchObject({ revision: 3, enabled: true, locale: "zh-TW" });
  expect(legacy.data).not.toHaveProperty("radarSearchIds");
  expect(legacy.data).not.toHaveProperty("radarSearchOptions");
  const { radarSearchIds: _ids, ...legacySettings } = desired;
  const legacyUpdate = await owner.client.rpc("notification_save", {
    p_data: { ...legacySettings, expectedRevision: 3 },
  });
  expect(legacyUpdate.error).toBeNull();
  expect(legacyUpdate.data).toMatchObject({ revision: 4, enabled: true });
  expect(legacyUpdate.data).not.toHaveProperty("radarSearchOptions");
  const current = await owner.client.rpc("notification_read_v2");
  expect(current.error).toBeNull();
  expect(current.data.radarSearchIds).toEqual([first.id]);
});
