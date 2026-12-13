import { setTimeout as sleep } from "node:timers/promises";
import { startupDiagnostic } from "./startup-diagnostic.mjs";

// Only fixed values from this classification can enter the Actions log.
function pullFailure(raw) {
  if (startupDiagnostic(raw).category !== "registry") return null;
  if (/applying migration|initiali[sz]ing schema|health check|unhealthy|not healthy/i.test(raw))
    return null;
  if (
    /access denied|unauthorized|forbidden|authentication required|manifest unknown|no matching manifest|invalid reference|not found|\b(?:401|403|404)\b|x509:/i.test(
      raw,
    )
  )
    return null;
  if (/too ?many ?requests|\b429\b/i.test(raw)) return "rate_limit";
  if (/timeout|timed out|unexpected EOF|connection reset|temporary failure|\b50[0234]\b/i.test(raw))
    return "transport";
  // The CLI sometimes gives only a generic pull failure when the registry disconnects.
  return /failed to pull/i.test(raw) ? "pull" : null;
}

/**
 * @param {() => Promise<{ code: number | null, stdout: string, stderr: string }>} start
 * @param {{ actions: boolean, wait?: (delay: number) => Promise<void>, report?: (line: string) => void }} options
 */
export async function startIdentity(start, { actions, wait = sleep, report = console.warn }) {
  const delays = actions ? [15000, 45000] : [];
  for (let attempt = 0; ; attempt++) {
    const result = await start();
    if (result.code === 0 || result.code === null || attempt >= delays.length) return result;
    const reason = pullFailure(result.stdout + "\n" + result.stderr);
    if (!reason) return result;
    const delay = delays[attempt];
    report(JSON.stringify({ event: "identity.pull_retry", reason, attempt: attempt + 1, delay }));
    await wait(delay);
  }
}
