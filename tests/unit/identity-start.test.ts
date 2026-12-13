import { expect, test, vi } from "vitest";
import { startIdentity } from "../../scripts/identity-start.mjs";

const failure = (stderr: string) => ({ code: 1, stdout: "private local output", stderr });
const ready = { code: 0, stdout: "private credentials", stderr: "" };

function run(...attempts: ReturnType<typeof failure>[]) {
  const start = vi.fn(async () => {
    const result = attempts.shift();
    if (!result) throw new Error("Unexpected startup attempt");
    return result;
  });
  const wait = vi.fn(async (_delay: number) => {});
  const report = vi.fn();
  return { start, wait, report, actions: true };
}

test("CI retries only the failed pull and discloses no raw CLI output", async () => {
  const options = run(failure("failed to pull registry image: toomanyrequests PRIVATE"), ready);
  expect(await startIdentity(options.start, options)).toBe(ready);
  expect(options.start).toHaveBeenCalledTimes(2);
  expect(options.wait.mock.calls).toEqual([[15000]]);
  expect(options.report.mock.calls.map(([line]) => JSON.parse(line))).toEqual([
    { event: "identity.pull_retry", reason: "rate_limit", attempt: 1, delay: 15000 },
  ]);
});

test("CI returns the final failure after two bounded waits", async () => {
  const last = failure("failed to pull image: unexpected EOF");
  const options = run(failure("registry timeout"), failure("failed to pull image"), last);
  expect(await startIdentity(options.start, options)).toBe(last);
  expect(options.wait.mock.calls).toEqual([[15000], [45000]]);
  expect(options.report).toHaveBeenCalledTimes(2);
});

test("a new database error ends retries immediately", async () => {
  const db = failure("failed to pull image earlier\nERROR SQLSTATE 42501");
  const options = run(failure("failed to pull image: 503"), db);
  expect(await startIdentity(options.start, options)).toBe(db);
  expect(options.start).toHaveBeenCalledTimes(2);
});

test.each([
  "failed to pull: pull access denied",
  "failed to pull: manifest unknown",
  "failed to pull: unauthorized",
  "failed to pull: x509: invalid certificate",
  "failed to pull image\nApplying migration 20261215120000_example.sql...",
  "failed to pull image\nhealth check failed",
  "failed to pull image\nFailed to apply migration",
  "dial tcp: connection refused",
  "unknown startup failure",
])("propagates a non-retryable error immediately: %s", async (reason) => {
  const result = failure(reason);
  const options = run(result);
  expect(await startIdentity(options.start, options)).toBe(result);
  expect(options.wait).not.toHaveBeenCalled();
  expect(options.report).not.toHaveBeenCalled();
});

test("local startup and successful CI startup both run once", async () => {
  const failed = failure("failed to pull image");
  const local = run(failed);
  expect(await startIdentity(local.start, { ...local, actions: false })).toBe(failed);
  const ci = run(ready);
  expect(await startIdentity(ci.start, ci)).toBe(ready);
  expect(ci.wait).not.toHaveBeenCalled();
  expect(local.wait).not.toHaveBeenCalled();
});
