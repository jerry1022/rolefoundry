import { describe, expect, it, vi } from "vitest";
import { parseEmployerPosting } from "../../src/modules/jobs/employer-posting";
import { probeEmployerPosting } from "../../src/modules/jobs/adapters/employer-check";

vi.mock("server-only", () => ({}));

const signal = new AbortController().signal;
const uuid = "1126514d-1195-447f-8ab4-f14b4f0c56e6";
const greenhouse = { provider: "greenhouse", board: "example", postingId: "1234" } as const;

describe("employer posting checks", () => {
  it("extracts only official posting identifiers", () => {
    expect(parseEmployerPosting("https://boards.greenhouse.io/example/jobs/1234?ref=test")).toEqual(
      greenhouse,
    );
    expect(
      parseEmployerPosting(`https://jobs.eu.lever.co/example/${uuid.toUpperCase()}/apply`),
    ).toEqual({
      provider: "lever-eu",
      board: "example",
      postingId: uuid,
    });
    for (const url of [
      "https://jobs.example.invalid/example/jobs/1234",
      "https://job-boards.greenhouse.io.example.invalid/example/jobs/1234",
      "https://user@job-boards.greenhouse.io/example/jobs/1234",
      "https://job-boards.greenhouse.io:4433/example/jobs/1234",
      "http://job-boards.greenhouse.io/example/jobs/1234",
      "https://job-boards.greenhouse.io/example%2fother/jobs/1234",
    ]) {
      expect(parseEmployerPosting(url)).toBeNull();
    }
  });

  it("requests only the fixed regional endpoint and requires a matching posting ID", async () => {
    const posting = { provider: "lever-eu", board: "example", postingId: uuid } as const;
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ id: uuid }));
    await expect(probeEmployerPosting(posting, signal, fetcher)).resolves.toBe("listed");
    expect(fetcher).toHaveBeenCalledWith(
      `https://api.eu.lever.co/v0/postings/example/${uuid}?mode=json`,
      expect.objectContaining({ redirect: "error", cache: "no-store" }),
    );
    fetcher.mockResolvedValue(Response.json({ id: "wrong-id" }));
    await expect(probeEmployerPosting(posting, signal, fetcher)).resolves.toBe("unavailable");
  });

  it("distinguishes missing postings from throttling, bad JSON, and network failures", async () => {
    const fetcher = vi.fn<typeof fetch>();
    fetcher.mockResolvedValueOnce(new Response(null, { status: 404 }));
    fetcher.mockResolvedValueOnce(new Response(null, { status: 429 }));
    fetcher.mockResolvedValueOnce(new Response("<html>Unavailable</html>"));
    fetcher.mockResolvedValueOnce(
      new Response("invalid", { headers: { "Content-Type": "application/json" } }),
    );
    fetcher.mockRejectedValueOnce(new Error("network failure"));
    await expect(probeEmployerPosting(greenhouse, signal, fetcher)).resolves.toBe("not-listed");
    for (let attempt = 0; attempt < 4; attempt++) {
      await expect(probeEmployerPosting(greenhouse, signal, fetcher)).resolves.toBe("unavailable");
    }
  });

  it("checks that an Ashby posting is listed on the associated board", async () => {
    const posting = { provider: "ashby", board: "example", postingId: uuid } as const;
    const jobUrl = `https://jobs.ashbyhq.com/example/${uuid}`;
    const fetcher = vi.fn<typeof fetch>();
    fetcher.mockResolvedValueOnce(Response.json({ jobs: [{ jobUrl, isListed: true }] }));
    fetcher.mockResolvedValueOnce(Response.json({ jobs: [{ jobUrl, isListed: false }] }));
    fetcher.mockResolvedValueOnce(new Response(null, { status: 404 }));
    await expect(probeEmployerPosting(posting, signal, fetcher)).resolves.toBe("listed");
    await expect(probeEmployerPosting(posting, signal, fetcher)).resolves.toBe("not-listed");
    await expect(probeEmployerPosting(posting, signal, fetcher)).resolves.toBe("unavailable");
  });

  it("checks large Ashby boards and cancels boards that exceed the byte limit", async () => {
    const posting = { provider: "ashby", board: "example", postingId: uuid } as const;
    const largeBoard = Response.json({
      jobs: [
        {
          jobUrl: `https://jobs.ashbyhq.com/example/${uuid}`,
          isListed: true,
          descriptionHtml: "x".repeat(18 * 1024 * 1024),
        },
      ],
    });
    const cancel = vi.fn();
    const block = new Uint8Array(1024 * 1024);
    const oversizedBoard = new Response(
      new ReadableStream({
        pull(controller) {
          controller.enqueue(block);
        },
        cancel,
      }),
      { headers: { "Content-Type": "application/json" } },
    );
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(largeBoard)
      .mockResolvedValueOnce(oversizedBoard);
    await expect(probeEmployerPosting(posting, signal, fetcher)).resolves.toBe("listed");
    await expect(probeEmployerPosting(posting, signal, fetcher)).resolves.toBe("unavailable");
    expect(cancel).toHaveBeenCalledOnce();
  });
});
