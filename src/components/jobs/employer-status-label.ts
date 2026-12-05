import type { z } from "zod";
import type { employerCheckStatus } from "@/modules/jobs/employer-posting";

export function employerStatusLabel(
  status: z.infer<typeof employerCheckStatus>,
  t: (key: string) => string,
) {
  switch (status) {
    case "pending":
      return t("Employer posting check pending");
    case "listed":
      return t("Posting found at the employer");
    case "not-listed":
      return t("Posting was not found at the employer");
    case "unavailable":
      return t("Employer posting could not be checked");
  }
}
