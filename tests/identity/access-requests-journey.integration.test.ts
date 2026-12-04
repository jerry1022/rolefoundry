import { beforeAll, afterAll, it, expect } from "vitest";
import { chromium, expect as webExpect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createHmac } from "node:crypto";
import { chmod } from "node:fs/promises";
import { createTransport } from "nodemailer";
import { LocalFixtures, type LocalMember } from "../support/local-fixtures";
import { captureSmtp } from "../support/capture-smtp";
// The adapter is loaded with Node's server condition by the identity test runner.
import { vi } from "vitest";
vi.mock("server-only", () => ({}));
import { accessInvitationDelivery } from "../../src/modules/identity/access-requests-delivery";
let stack: LocalFixtures, admin: LocalMember;
beforeAll(async () => {
  stack = await LocalFixtures.open();
  admin = await stack.member(true);
});
afterAll(async () => {
  await stack?.close();
});
async function codeFor(email: string) {
  const origin = stack.env.MAILPIT_URL;
  if (!["127.0.0.1", "localhost"].includes(new URL(origin).hostname))
    throw Error("Local mailbox only");
  for (let n = 0; n < 30; n++) {
    const list = await (
      await fetch(`${origin}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)
    ).json();
    const message = list.messages?.find((m: { To: { Address: string }[] }) =>
      m.To.some((to) => to.Address === email),
    );
    if (message) {
      const body = await (await fetch(`${origin}/api/v1/message/${message.ID}`)).json();
      const code = `${body.Text ?? ""} ${body.HTML ?? ""}`.match(/\b\d{6}\b/)?.[0];
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw Error("Local OTP email unavailable");
}
it("takes a visitor through localized opt-in, deliberate review, local SMTP and verified member activation", async () => {
  const email = `rf-access-journey-${crypto.randomUUID()}@identity.test.invalid`,
    ip = `2001:db8::${crypto.randomUUID().slice(0, 4)}`,
    ipBucket =
      "ip:" +
      createHmac("sha256", stack.env.SERVICE_ROLE_KEY)
        .update(`access-requests:v1:${ip}`)
        .digest("hex");
  const windows = (
    await stack.sql.query(
      "select date_trunc('hour',clock_timestamp()) as hour,date_trunc('day',clock_timestamp() at time zone 'UTC') at time zone 'UTC' as day",
    )
  ).rows[0];
  const browser = await chromium.launch(),
    context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
      extraHTTPHeaders: { "x-forwarded-for": ip },
    }),
    page = await context.newPage(),
    adminContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    }),
    capture = await captureSmtp(),
    transport = createTransport({
      host: "127.0.0.1",
      port: capture.port,
      secure: false,
      ignoreTLS: true,
      connectionTimeout: 1000,
      greetingTimeout: 1000,
      socketTimeout: 2000,
    });
  let submitted = 0;
  page.setDefaultTimeout(5000);
  const aiCalls: string[] = [];
  page.on("request", (r) => {
    if (
      r.method() === "POST" &&
      /\/api\/v1\/(interviews|assessments|learning-plans|matches)/.test(new URL(r.url()).pathname)
    )
      aiCalls.push(r.url());
  });
  try {
    await page.goto(stack.origin + "/account/");
    await page
      .getByRole("link", { name: "Need an invitation? Request workspace access.", exact: true })
      .click();
    await webExpect(page).toHaveURL(stack.origin + "/request-access/");
    await webExpect(
      page.getByRole("heading", { name: "Request workspace access", exact: true }),
    ).toBeVisible();
    for (const [language, locale] of [
      ["EN English", "en"],
      ["中文 繁體中文", "zh-TW"],
      ["日本語 日本語", "ja"],
    ]) {
      await page.getByRole("button", { name: language, exact: true }).click();
      await webExpect(page.locator("html")).toHaveAttribute("lang", locale);
      const themeLabels =
        locale === "zh-TW"
          ? ["淺色主題", "深色主題"]
          : locale === "ja"
            ? ["ライトテーマ", "ダークテーマ"]
            : ["Light theme", "Dark theme"];
      for (const [i, theme] of ["Light", "Dark"].entries()) {
        await page.getByRole("button", { name: themeLabels[i], exact: true }).click();
        await webExpect(page.locator("html")).toHaveAttribute("data-theme", theme.toLowerCase());
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      }
    }
    await page.screenshot({ path: ".local/access-request-public-mobile.png", fullPage: true });
    await chmod(".local/access-request-public-mobile.png", 0o600);
    await page.getByRole("button", { name: "EN English", exact: true }).click();
    await webExpect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.getByLabel("Email address", { exact: true }).fill(email);
    await page.getByRole("checkbox").check();
    const receipt = page.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        new URL(r.url()).pathname === "/api/v1/identity/access-requests/" &&
        r.status() !== 308,
    );
    await page.getByRole("button", { name: "Submit access request", exact: true }).click();
    expect((await receipt).status()).toBe(202);
    submitted++;
    await webExpect(
      page.getByText("Request received. If approved, use the invitation email to sign in.", {
        exact: true,
      }),
    ).toBeVisible();
    await webExpect(page.getByLabel("Email address", { exact: true })).toHaveValue("");
    await webExpect(page.getByRole("checkbox")).not.toBeChecked();
    expect(
      Number(
        (await stack.sql.query("select count(*) from auth.users where email=$1", [email])).rows[0]
          .count,
      ),
    ).toBe(0);
    expect((await stack.request("identity/signin", undefined, "POST", { email })).status).toBe(202);
    expect(
      Number(
        (await stack.sql.query("select count(*) from auth.users where email=$1", [email])).rows[0]
          .count,
      ),
    ).toBe(0);
    await adminContext.addCookies(
      admin.cookie.split("; ").map((part) => {
        const at = part.indexOf("=");
        return {
          name: part.slice(0, at),
          value: part.slice(at + 1),
          url: stack.origin,
          httpOnly: true,
          sameSite: "Lax" as const,
        };
      }),
    );
    const manager = await adminContext.newPage();
    manager.setDefaultTimeout(5000);
    await manager.goto(stack.origin + "/account/");
    const queue = manager.getByRole("region", { name: "Visitor access requests", exact: true }),
      card = queue.locator("article").filter({ hasText: email });
    await webExpect(card).toBeVisible();
    await card.getByRole("button", { name: "Review approval", exact: true }).click();
    await card.getByRole("button", { name: "Cancel", exact: true }).click();
    await webExpect(card.getByRole("group")).toHaveCount(0);
    await card.getByRole("button", { name: "Review approval", exact: true }).click();
    const review = manager.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        r.url().includes("/access-requests/") &&
        r.url().includes("/review/") &&
        r.status() !== 308,
    );
    await card.getByRole("button", { name: "Approve and queue invitation", exact: true }).click();
    const reviewed = await review;
    expect(reviewed.status()).toBe(200);
    expect(reviewed.request().postDataJSON().expectedOwnerId).toBe(admin.id);
    await webExpect(card.getByText("Workspace access approved", { exact: true })).toBeVisible();
    await webExpect(card.getByText("Invitation email queued", { exact: true })).toBeVisible();
    expect(
      Number(
        (await stack.sql.query("select count(*) from auth.users where email=$1", [email])).rows[0]
          .count,
      ),
    ).toBe(0);
    const row = (
      await stack.sql.query("select id from public.identity_access_requests where email=$1", [
        email,
      ])
    ).rows[0];
    const queued = await stack.sql.query(
      "select id from public.identity_access_requests where status='approved' and mail_state in ('queued','retry') and mail_available_at<=clock_timestamp() order by mail_available_at,created_at,id",
    );
    expect(queued.rows.map((r) => r.id)).toEqual([row.id]);
    expect(
      await accessInvitationDelivery(stack.privileged, {
        transport,
        from: "sender@identity.test.invalid",
        origin: stack.origin,
      }).tick(new AbortController().signal),
    ).toBe(1);
    expect(capture.messages).toHaveLength(1);
    expect(capture.messages[0].to).toEqual([email]);
    await queue.getByRole("button", { name: "Refresh access requests", exact: true }).click();
    await webExpect(
      card.getByText("Invitation accepted by the mail server", { exact: true }),
    ).toBeVisible();
    for (const [language, locale] of [
      ["EN English", "en"],
      ["中文 繁體中文", "zh-TW"],
      ["日本語 日本語", "ja"],
    ]) {
      await manager.getByRole("button", { name: language, exact: true }).click();
      await webExpect(manager.locator("html")).toHaveAttribute("lang", locale);
      expect(await manager.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      expect((await new AxeBuilder({ page: manager }).analyze()).violations).toEqual([]);
    }
    await manager
      .locator(".access-request-administration")
      .screenshot({ path: ".local/access-request-admin-mobile.png" });
    await chmod(".local/access-request-admin-mobile.png", 0o600);
    await page.getByRole("link", { name: "Sign in with an invitation.", exact: true }).click();
    await webExpect(page).toHaveURL(stack.origin + "/account/");
    await webExpect(
      page.getByRole("heading", { name: "Sign in with an invitation.", exact: true }),
    ).toBeVisible();
    await page.getByLabel("Email address", { exact: true }).fill(email);
    await page.getByRole("button", { name: "Send sign-in code", exact: true }).click();
    await webExpect(page.getByLabel("Sign-in code", { exact: true })).toBeVisible();
    await page.getByLabel("Sign-in code", { exact: true }).fill(await codeFor(email));
    await page.getByRole("button", { name: "Verify and sign in", exact: true }).click();
    await webExpect(
      page.getByRole("heading", { name: "Signed in as a member", exact: true }),
    ).toBeVisible();
    const session = await context.request.get(stack.origin + "/api/v1/identity/session/");
    expect(session.status()).toBe(200);
    expect((await session.json()).data.role).toBe("member");
    expect(
      (
        await context.request.get(stack.origin + "/api/v1/identity/admin/access-requests/")
      ).status(),
    ).toBe(403);
    expect(aiCalls).toEqual([]);
  } finally {
    transport.close();
    await capture.close();
    await adminContext.close();
    await context.close();
    await browser.close();
    const cleanup = await stack.sql.connect();
    try {
      const users = await cleanup.query("select id from auth.users where email=$1", [email]);
      const attempt =
        (
          await cleanup.query(
            "select mail_attempts from public.identity_access_requests where email_hash=public.identity_email_hash($1)",
            [email],
          )
        ).rows[0]?.mail_attempts ?? 0;
      await cleanup.query(
        "delete from public.identity_access_requests where email_hash=public.identity_email_hash($1)",
        [email],
      );
      for (const user of users.rows) {
        await cleanup.query(
          "delete from public.identity_audit where actor_id=$1 or subject_id=$1",
          [user.id],
        );
        const removed = await stack.privileged.auth.admin.deleteUser(user.id);
        if (removed.error) throw Error("Unable to remove the owned access fixture");
      }
      await cleanup.query(
        "delete from public.invitations where email_hash=public.identity_email_hash($1)",
        [email],
      );
      await cleanup.query(
        "delete from public.identity_otp_requests where email_hash=public.identity_email_hash($1)",
        [email],
      );
      await cleanup.query("begin");
      for (const [name, start, n] of [
        [ipBucket, windows.hour, submitted],
        ["intake", windows.day, submitted],
        ["invitation-mail", windows.day, attempt],
      ]) {
        const r = await cleanup.query(
          "select attempts from public.identity_access_request_limits where bucket=$1 and window_start=$2 for update",
          [name, start],
        );
        if (r.rows.length && Number(n) > 0) {
          if (r.rows[0].attempts <= Number(n))
            await cleanup.query(
              "delete from public.identity_access_request_limits where bucket=$1 and window_start=$2",
              [name, start],
            );
          else
            await cleanup.query(
              "update public.identity_access_request_limits set attempts=attempts-$3 where bucket=$1 and window_start=$2",
              [name, start, n],
            );
        }
      }
      await cleanup.query("commit");
    } catch (e) {
      await cleanup.query("rollback");
      throw e;
    } finally {
      cleanup.release();
    }
  }
});
