import { beforeAll, afterAll, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { chromium, expect as webExpect } from "@playwright/test";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";
import {
  shareResultSchema,
  publicShareSchema,
  type ShareInput,
  type ShareResult,
} from "../../src/modules/outcomes/sharing";
let stack: LocalFixtures,
  owner: LocalMember,
  other: LocalMember,
  packetId: string,
  doc: string,
  projectId: string;
const complete = crypto.randomUUID(),
  learning = crypto.randomUUID(),
  contact = crypto.randomUUID();
const requirement = "Build a Python validation pipeline with evaluation.";
beforeAll(async () => {
  stack = await LocalFixtures.open();
  owner = await stack.member();
  other = await stack.member();
  doc = crypto.randomUUID();
  const version = crypto.randomUUID();
  await stack.sql.query(
    "insert into public.resume_documents(id,user_id,filename,source_kind,request_key,request_hash,status,current_version) values($1,$2,'authored-share-fixture.txt','text',$3,'synthetic','confirmed',1)",
    [doc, owner.id, crypto.randomUUID()],
  );
  const facts = [
    {
      id: complete,
      text: "Authored completed Python project",
      kind: "project",
      state: "completed",
      skillIds: ["python"],
      sourceBlockId: null,
    },
    {
      id: learning,
      text: "Authored learning goal",
      kind: "skill-claim",
      state: "learning",
      skillIds: ["evaluation"],
      sourceBlockId: null,
    },
    {
      id: contact,
      text: "Private contact secret",
      kind: "contact",
      state: "unspecified",
      skillIds: [],
      sourceBlockId: null,
    },
  ];
  await stack.sql.query(
    "insert into public.resume_versions(id,document_id,version,content,dictionary_version) values($1,$2,1,$3,(select max(version) from public.dictionary_versions))",
    [
      version,
      doc,
      { facts, sections: [{ id: complete, heading: "Authored", factIds: facts.map((f) => f.id) }] },
    ],
  );
  const packet = await stack.request(
    "outcomes/packets",
    owner,
    "POST",
    {
      title: "Authored sharing role",
      company: "Synthetic company",
      description: requirement,
      resumeVersionId: version,
      locale: "en",
    },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(packet.status).toBe(201);
  packetId = (await packet.json()).data.id;
  const project = await stack.request(
    "outcomes/projects",
    owner,
    "POST",
    { packetId, requirement, locale: "en" },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(project.status).toBe(201);
  projectId = (await project.json()).data.id;
  expect(
    (
      await stack.request(`outcomes/projects/${projectId}`, owner, "PATCH", {
        expectedRevision: 1,
        completed: ["baseline"],
        evidenceUrl: "https://example.com/authored-evidence",
        note: "Private project note",
      })
    ).status,
  ).toBe(200);
});
afterAll(async () => {
  await stack?.close();
});
const input = (): ShareInput => ({
  packetId,
  publicName: "Authored candidate",
  factIds: [complete, learning],
  projectIds: [projectId],
  projectRevisions: { [projectId]: 2 },
  publishConsent: true,
});
async function publish(
  data: ShareInput = input(),
  key = crypto.randomUUID(),
): Promise<ShareResult> {
  const r = await stack.request("outcomes/shares", owner, "POST", data, { "Idempotency-Key": key });
  expect(r.status).toBe(201);
  return shareResultSchema.parse((await r.json()).data);
}
async function read(token: string, user?: LocalMember) {
  return stack.request("outcomes/public-evidence", user, "POST", { token });
}
it("publishes only explicit owner-selected fields with identical anonymous and other-owner reads", async () => {
  expect((await stack.request("outcomes/shares")).status).toBe(401);
  expect(
    (
      await stack.request(
        "outcomes/shares",
        owner,
        "POST",
        { ...input(), publishConsent: false },
        { "Idempotency-Key": crypto.randomUUID() },
      )
    ).status,
  ).toBe(400);
  expect(
    (
      await stack.request("outcomes/shares", other, "POST", input(), {
        "Idempotency-Key": crypto.randomUUID(),
      })
    ).status,
  ).toBe(404);
  expect(
    (
      await stack.request(
        "outcomes/shares",
        owner,
        "POST",
        { ...input(), factIds: [contact] },
        { "Idempotency-Key": crypto.randomUUID() },
      )
    ).status,
  ).toBe(400);
  const key = crypto.randomUUID(),
    result = await publish(input(), key);
  expect(result.token?.length).toBe(43);
  const anonymous = await read(result.token!);
  expect(anonymous.status).toBe(200);
  expect(anonymous.headers.get("cache-control")).toBe("no-store");
  expect(anonymous.headers.get("referrer-policy")).toBe("no-referrer");
  expect(anonymous.headers.get("x-robots-tag")).toContain("noindex");
  const body = (await anonymous.json()).data;
  publicShareSchema.parse(body);
  expect(body.facts).toHaveLength(2);
  expect(body.facts.some((f: { state: string }) => f.state === "learning")).toBe(true);
  for (const privateValue of [
    owner.id,
    contact,
    "Private contact secret",
    "Private project note",
    "resumeVersionId",
    "packetId",
    "token_hash",
  ])
    expect(JSON.stringify(body)).not.toContain(privateValue);
  expect((await (await read(result.token!, other)).json()).data).toEqual(body);
  const repeated = await publish(input(), key);
  expect(repeated.share.id).toBe(result.share.id);
  expect(repeated.token).toBeNull();
  const exportData = await stack.sql.query("select public.account_export_snapshot($1) as payload", [
    owner.id,
  ]);
  const shares = JSON.stringify(exportData.rows[0].payload.data.evidenceShares);
  expect(shares).not.toContain(result.token!);
  expect(shares).not.toContain(createHash("sha256").update(result.token!).digest("hex"));
  expect((await owner.client.from("evidence_shares").select("*")).error).not.toBeNull();
});
it("expires, replaces, revokes and deletes links with revision and owner guards", async () => {
  const result = await publish();
  await stack.sql.query(
    "update public.evidence_shares set expires_at=clock_timestamp()-interval '1 second' where id=$1",
    [result.share.id],
  );
  expect((await read(result.token!)).status).toBe(404);
  const replace = await stack.request(`outcomes/shares/${result.share.id}/rotate`, owner, "POST", {
    expectedRevision: 1,
    publishConsent: true,
  });
  expect(replace.status).toBe(200);
  const next = shareResultSchema.parse((await replace.json()).data);
  expect((await read(result.token!)).status).toBe(404);
  expect((await read(next.token!)).status).toBe(200);
  expect(
    (
      await stack.request(`outcomes/shares/${result.share.id}/revoke`, other, "POST", {
        expectedRevision: 2,
      })
    ).status,
  ).toBe(404);
  expect(
    (
      await stack.request(`outcomes/shares/${result.share.id}/revoke`, owner, "POST", {
        expectedRevision: 1,
      })
    ).status,
  ).toBe(409);
  expect(
    (
      await stack.request(`outcomes/shares/${result.share.id}/revoke`, owner, "POST", {
        expectedRevision: 2,
      })
    ).status,
  ).toBe(200);
  expect((await read(next.token!)).status).toBe(404);
  expect(
    (
      await stack.request(`outcomes/shares/${result.share.id}`, owner, "DELETE", {
        expectedRevision: 3,
      })
    ).status,
  ).toBe(200);
  expect((await read("malformed")).status).toBe(404);
});
it("supports mobile preview and explicit publication, then anonymous viewing and revocation", async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } }),
    publicContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await context.addCookies(
      owner.cookie.split("; ").map((part) => {
        const i = part.indexOf("=");
        return {
          name: part.slice(0, i),
          value: part.slice(i + 1),
          url: stack.origin,
          httpOnly: true,
          sameSite: "Lax" as const,
        };
      }),
    );
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    await page.goto(`${stack.origin}/share/`);
    await page.getByLabel("Saved preparation packets", { exact: true }).selectOption(packetId);
    await page
      .getByRole("checkbox", { name: "Authored completed Python project", exact: true })
      .check();
    await page.getByRole("button", { name: "Preview selected evidence", exact: true }).click();
    const publishButton = page.getByRole("button", {
      name: "Publish selected evidence",
      exact: true,
    });
    await webExpect(publishButton).toBeDisabled();
    await page
      .getByRole("checkbox", {
        name: "I reviewed this preview and agree to publish these selected fields for seven days.",
        exact: true,
      })
      .check();
    await publishButton.click();
    const url = await page.getByLabel("Copy this share URL now", { exact: true }).inputValue();
    const publicPage = await publicContext.newPage();
    await publicPage.goto(url);
    await webExpect(
      publicPage.getByText("Authored completed Python project", { exact: true }),
    ).toBeVisible();
    await publicPage.screenshot({ path: ".local/evidence-public-mobile.png", fullPage: true });
    await webExpect(publicPage.getByText("Private contact secret", { exact: true })).toHaveCount(0);
    const revokeResponse = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.status() !== 308 &&
        /\/api\/v1\/outcomes\/shares\/[^/]+\/revoke\/?$/.test(new URL(response.url()).pathname),
    );
    await page.getByRole("button", { name: "Revoke link", exact: true }).click();
    // The action is also disabled while the request is pending. Wait for the
    // server acknowledgement and the owner view to remove the revoked URL.
    expect((await revokeResponse).status()).toBe(200);
    await webExpect(page.getByLabel("Copy this share URL now", { exact: true })).toHaveCount(0);
    await publicPage.reload();
    await webExpect(
      publicPage.getByText("This share is unavailable, expired or revoked.", { exact: true }),
    ).toBeVisible();
    await webExpect(
      publicPage.getByText("Authored completed Python project", { exact: true }),
    ).toHaveCount(0);
  } finally {
    await context.close();
    await publicContext.close();
    await browser.close();
  }
});
it("revokes changed sources and inactive owners, and purges shares on source resume deletion", async () => {
  const before = await publish();
  expect(
    (
      await stack.request(`outcomes/projects/${projectId}`, owner, "PATCH", {
        expectedRevision: 2,
        completed: ["baseline"],
        evidenceUrl: "https://example.com/changed-evidence",
        note: "Private update",
      })
    ).status,
  ).toBe(200);
  expect((await read(before.token!)).status).toBe(404);
  expect(
    (
      await stack.request("outcomes/shares", owner, "POST", input(), {
        "Idempotency-Key": crypto.randomUUID(),
      })
    ).status,
  ).toBe(400);
  const current = { ...input(), projectRevisions: { [projectId]: 3 } };
  const active = await publish(current);
  await stack.sql.query("update public.profiles set status='inactive' where user_id=$1", [
    owner.id,
  ]);
  expect((await read(active.token!)).status).toBe(404);
  await stack.sql.query("update public.profiles set status='active' where user_id=$1", [owner.id]);
  expect((await read(active.token!)).status).toBe(404);
  const final = await publish(current);
  await stack.sql.query(
    "update public.resume_documents set deleted_at=clock_timestamp(),status='deleted' where id=$1",
    [doc],
  );
  expect((await read(final.token!)).status).toBe(404);
  const rows = await stack.sql.query(
    "select count(*) from public.evidence_shares where user_id=$1",
    [owner.id],
  );
  expect(Number(rows.rows[0].count)).toBe(0);
});
