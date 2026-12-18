import { it, expect, vi } from "vitest";
import { checkDirectPage, refreshDirectPages } from "../../src/modules/jobs/adapters/direct-page";
vi.mock("server-only", () => ({}));
const signal = new AbortController().signal;
const job = {
  title: "ML Engineer",
  company: "Example",
  location: "Taipei, Taiwan",
  url: "https://job-boards.greenhouse.io/example/jobs/123",
  posting: { provider: "greenhouse", board: "example", postingId: "123" },
};
const form = '<form action="/example/jobs/123" id="application-form">';
const page = (body: string, status = 200) =>
  new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
function greenhouse(content = "", location = job.location) {
  const data = {
    state: {
      errors: null,
      loaderData: {
        "routes/$url_token_.jobs_.$job_post_id": {
          jobPostId: "123",
          urlToken: "example",
          submitPath: "https://boards.greenhouse.io/example/jobs/123",
          jobPost: {
            company_name: job.company,
            title: job.title,
            job_post_location: location,
            content,
          },
        },
      },
    },
  };
  return "<script>window.__remixContext = " + JSON.stringify(data) + ";</script>" + form;
}
it("requires the matching identity, application form, and reviewed city combination", async () => {
  const multi = { ...job, location: "Taipei, Taiwan or Tokyo, Japan" };
  const valid = greenhouse('An example with { and "}": ' + multi.location + ".", "Tokyo, Japan");
  const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(page(valid));
  expect(await checkDirectPage(multi, signal, fetcher)).toBe("confirmed");
  expect(fetcher).toHaveBeenCalledWith(
    job.url,
    expect.objectContaining({ redirect: "error", cache: "no-store" }),
  );
  for (const body of [
    greenhouse("This role is based in Tokyo, Japan.", "Tokyo, Japan"),
    valid.replace(job.company, "Other"),
    valid.replace(job.title, "Other"),
    valid.replace(form, ""),
    valid.replace("jobs/123", "jobs/456"),
    valid.replace("example", "other"),
    valid.replace(multi.location, "Taipei, Taiwan"),
  ]) {
    expect(await checkDirectPage(multi, signal, async () => page(body))).toBe("mismatch");
  }
});
it("never fetches unsupported, unregistered or noncanonical targets", async () => {
  const fetcher = vi.fn<typeof fetch>();
  for (const url of [
    job.url + "?other=1",
    job.url + "/",
    job.url.replace("example", "different"),
    "https://jobs.invalid/post",
  ]) {
    expect(await checkDirectPage({ ...job, url }, signal, fetcher)).toBe("unavailable");
  }
  expect(fetcher).not.toHaveBeenCalled();
});
it("rejects truncated pages, redirects, ambiguous state, malformed data and oversized HTML", async () => {
  const valid = greenhouse();
  for (const r of [
    page(valid, 206),
    page(valid, 301),
    page(valid, 404),
    page(valid + valid),
    page(valid.slice(0, 80)),
    page("x".repeat(1024 * 1024) + valid),
    new Response(valid),
    page("sign in"),
  ]) {
    expect(await checkDirectPage(job, signal, async () => r)).toBe("unavailable");
  }
});
it("checks the Ashby role separately from the board, including visibility and employer identity", async () => {
  const id = crypto.randomUUID();
  const target = {
    ...job,
    url: "https://jobs.ashbyhq.com/example/" + id,
    posting: { provider: "ashby", board: "example", postingId: id },
  };
  const posting = {
    id,
    title: job.title,
    locationName: job.location,
    isListed: true,
    isConfidential: false,
  };
  const html = (patch = {}, name = job.company) =>
    page(
      '<script nonce="fixture">window.__appData = ' +
        JSON.stringify({ organization: { name }, posting: { ...posting, ...patch } }) +
        '; throw new Error("never execute");</script>',
    );
  expect(await checkDirectPage(target, signal, async () => html())).toBe("confirmed");
  for (const patch of [
    { id: crypto.randomUUID() },
    { title: "other" },
    { locationName: "Tokyo" },
    { isListed: false },
    { isConfidential: true },
  ]) {
    expect(await checkDirectPage(target, signal, async () => html(patch))).toBe("mismatch");
  }
  expect(await checkDirectPage(target, signal, async () => html({}, "Other"))).toBe("mismatch");
});
it("limits an idle run and never acknowledges a cancelled request", async () => {
  const rpc = vi.fn((name: string) => ({
    abortSignal: async () => ({
      data:
        name === "catalog_direct_page_claim"
          ? { ...job, id: crypto.randomUUID(), token: crypto.randomUUID() }
          : true,
      error: null,
    }),
  }));
  const client = { rpc } as unknown as Parameters<typeof refreshDirectPages>[0];
  const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => page(greenhouse()));
  expect(await refreshDirectPages(client, signal, fetcher)).toBe(6);
  expect(fetcher).toHaveBeenCalledTimes(6);
  rpc.mockClear();
  const controller = new AbortController();
  expect(
    await refreshDirectPages(client, controller.signal, async () => {
      controller.abort();
      return page(greenhouse());
    }),
  ).toBe(0);
  expect(rpc).toHaveBeenCalledTimes(1);
});
