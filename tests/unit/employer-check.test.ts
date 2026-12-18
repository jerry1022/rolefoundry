import { describe, expect, it, vi } from "vitest";
import { parseEmployerPosting } from "../../src/modules/jobs/employer-posting";
import {
  probeEmployerPosting,
  runEmployerCheck,
} from "../../src/modules/jobs/adapters/employer-check";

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

describe("scheduled employer observations", () => {
  const claim = (board = "example") => ({
    id: crypto.randomUUID(),
    token: crypto.randomUUID(),
    posting: { provider: "ashby", board, postingId: crypto.randomUUID() },
  });
  function worker(claims: unknown[]) {
    const rpc = vi.fn((name: string, _args?: unknown) => ({
      abortSignal: async () => ({
        data: name === "catalog_employer_claim_batch" ? claims : claims.length,
        error: null,
      }),
    }));
    const client = { rpc } as unknown as Parameters<typeof runEmployerCheck>[0];
    return { rpc, client };
  }

  it("observes 100 leases in one fetch and one settlement with independent results", async () => {
    const claims = Array.from({ length: 100 }, () => claim());
    const { client, rpc } = worker(claims);
    const jobs = claims
      .slice(0, 80)
      .reverse()
      .map(({ posting }) => ({
        jobUrl: `https://jobs.ashbyhq.com/example/${posting.postingId}`,
      }));
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ jobs }));
    expect(await runEmployerCheck(client, signal, fetcher)).toBe(100);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc).toHaveBeenLastCalledWith("catalog_employer_settle_batch", {
      p_results: claims.map(({ id, token }, index) => ({
        id,
        token,
        status: index < 80 ? "listed" : "not-listed",
      })),
    });
  });

  it("does not declare jobs missing based on partial, ambiguous or mismatched boards", async () => {
    const claims = [claim(), claim()];
    const jobUrl = `https://jobs.ashbyhq.com/example/${claims[0].posting.postingId}`;
    for (const response of [
      Response.json({ jobs: [{ jobUrl }] }, { status: 206 }),
      Response.json({ jobs: [{ jobUrl }, { jobUrl, isListed: false }] }),
      Response.json({ jobs: [{ jobUrl: jobUrl.replace("/example/", "/other/") }] }),
      Response.json({ jobs: [{ jobUrl: "https://example.org/unknown" }] }),
      Response.json({}, { status: 429 }),
    ]) {
      const { client, rpc } = worker(claims);
      await runEmployerCheck(client, signal, async () => response);
      expect(rpc).toHaveBeenLastCalledWith("catalog_employer_settle_batch", {
        p_results: claims.map(({ id, token }) => ({ id, token, status: "unavailable" })),
      });
    }
  });

  it("refuses mixed boards and oversized batches before network access", async () => {
    const fetcher = vi.fn<typeof fetch>();
    for (const claims of [
      [claim(), claim("different")],
      [claim(), { ...claim(), posting: greenhouse }],
      Array.from({ length: 101 }, () => claim()),
    ]) {
      const { client, rpc } = worker(claims);
      await expect(runEmployerCheck(client, signal, fetcher)).rejects.toThrow();
      expect(rpc).toHaveBeenCalledOnce();
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("keeps single-posting endpoints separate and leaves aborted leases unsettled", async () => {
    const lease = { ...claim(), posting: greenhouse };
    const { client, rpc } = worker([lease]);
    expect(await runEmployerCheck(client, signal, async () => Response.json({ id: 1234 }))).toBe(1);
    expect(rpc).toHaveBeenLastCalledWith("catalog_employer_settle_batch", {
      p_results: [{ id: lease.id, token: lease.token, status: "listed" }],
    });
    const controller = new AbortController();
    const pending = worker([claim()]);
    expect(
      await runEmployerCheck(pending.client, controller.signal, async () => {
        controller.abort();
        return Response.json({ jobs: [] });
      }),
    ).toBe(0);
    expect(pending.rpc).toHaveBeenCalledOnce();
  });
});
