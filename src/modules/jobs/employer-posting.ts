import { z } from "zod";

const identifier = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$/);

export const employerPostingSchema = z.discriminatedUnion("provider", [
  z.object({
    provider: z.literal("greenhouse"),
    board: identifier,
    postingId: z.string().regex(/^[1-9][0-9]{0,15}$/),
  }),
  z.object({
    provider: z.enum(["lever", "lever-eu", "ashby"]),
    board: identifier,
    postingId: z.uuid().transform((id) => id.toLowerCase()),
  }),
]);
export type EmployerPosting = z.infer<typeof employerPostingSchema>;
export const employerCheckStatus = z.enum(["pending", "listed", "not-listed", "unavailable"]);
export const publicEmployerCheckSchema = z.object({
  status: employerCheckStatus,
  checkedAt: z.iso.datetime({ offset: true }).nullable(),
});
export const employerCheckAdminSchema = publicEmployerCheckSchema.extend({
  posting: employerPostingSchema,
});

export function parseEmployerPosting(input: string): EmployerPosting | null {
  const url = URL.parse(input);
  if (!url || url.protocol !== "https:" || url.username || url.password || url.port) return null;
  const path = url.pathname;
  const greenhouse = ["job-boards.greenhouse.io", "boards.greenhouse.io"].includes(url.hostname);
  const provider = greenhouse
    ? "greenhouse"
    : {
        "jobs.lever.co": "lever",
        "jobs.eu.lever.co": "lever-eu",
        "jobs.ashbyhq.com": "ashby",
      }[url.hostname];
  const parts = path.match(
    greenhouse ? /^\/([^/]+)\/jobs\/([^/]+)\/?$/ : /^\/([^/]+)\/([^/]+)(?:\/apply)?\/?$/,
  );
  if (!provider || !parts) return null;
  const parsed = employerPostingSchema.safeParse({
    provider,
    board: parts[1],
    postingId: parts[2],
  });
  return parsed.success ? parsed.data : null;
}

export function employerPostingUrl(posting: EmployerPosting) {
  const { provider, board, postingId } = posting;
  switch (provider) {
    case "greenhouse":
      return `https://job-boards.greenhouse.io/${board}/jobs/${postingId}`;
    case "ashby":
      return `https://jobs.ashbyhq.com/${board}/${postingId}`;
    case "lever-eu":
      return `https://jobs.eu.lever.co/${board}/${postingId}`;
    case "lever":
      return `https://jobs.lever.co/${board}/${postingId}`;
  }
}

export const openingAvailabilitySchema = z.object({
  status: z.enum(["listed", "not-listed", "unavailable"]),
  checkedAt: z.iso.datetime(),
  url: z.url(),
});
export type OpeningAvailability = z.infer<typeof openingAvailabilitySchema>;
