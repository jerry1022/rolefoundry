"use client";
import type { OpeningAlternative } from "@/modules/jobs/opening-alternatives";
import {
  createBookmarkClient,
  createSourceReportClient,
} from "@/modules/jobs/adapters/http-client";
import type { PublishedJob } from "@/modules/jobs/model";
import { PublicRolePage } from "./public-role";
const client = createBookmarkClient();
const reports = createSourceReportClient();
export function PublicRoleWorkspace({
  job,
  shareUrl,
  opening,
}: {
  job: PublishedJob;
  shareUrl: string;
  opening: {
    sourceId: string;
    url: string;
    recentlyVerified: boolean;
    alternatives?: OpeningAlternative[];
  };
}) {
  return (
    <PublicRolePage
      key={job.versionId}
      job={job}
      shareUrl={shareUrl}
      opening={opening}
      client={client}
      reports={reports}
    />
  );
}
