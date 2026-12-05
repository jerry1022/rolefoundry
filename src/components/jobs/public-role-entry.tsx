"use client";
import {
  createBookmarkClient,
  createSourceReportClient,
} from "@/modules/jobs/adapters/http-client";
import type { PublishedJob } from "@/modules/jobs/model";
import { PublicRolePage } from "./public-role";
const client = createBookmarkClient();
const reports = createSourceReportClient();
export function PublicRoleWorkspace({ job, shareUrl }: { job: PublishedJob; shareUrl: string }) {
  return (
    <PublicRolePage
      key={job.versionId}
      job={job}
      shareUrl={shareUrl}
      client={client}
      reports={reports}
    />
  );
}
