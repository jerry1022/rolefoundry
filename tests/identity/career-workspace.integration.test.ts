import { beforeAll, afterAll, it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import { LocalFixtures } from "../support/local-fixtures";
let stack: LocalFixtures;
beforeAll(async () => {
  stack = await LocalFixtures.open();
});
afterAll(async () => {
  if (stack) await stack.close();
});
it("enforces coaching leases and showcase revocation in the actual database", async () => {
  const client = await stack.sql.connect();
  try {
    await client.query("begin");
    await client.query(await readFile("tests/interview/career-workspace.sql", "utf8"));
    await client.query(await readFile("tests/interview/retakes.sql", "utf8"));
    await client.query(await readFile("tests/interview/notifications.sql", "utf8"));
    const result = await client.query(`select
      has_table_privilege('anon','public.profile_showcases','select') as table_read,
      has_function_privilege('anon','public.profile_showcase_read()','execute') as private_read,
      has_function_privilege('anon','public.profile_showcase_public(uuid)','execute') as public_read,
      has_function_privilege('authenticated','public.interview_coach_claim(uuid,uuid,integer,text,text)','execute') as claim`);
    expect(result.rows[0]).toEqual({
      table_read: false,
      private_read: false,
      public_read: true,
      claim: false,
    });
  } finally {
    await client.query("rollback");
    client.release();
  }
});
