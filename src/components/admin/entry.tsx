"use client";
import { DeletionAdministration } from "../account-deletion/administration";
import { createDeletionAdminClient } from "@/modules/account-deletion/adapters/http-client";
import { AdminScreen } from "../demo/admin";
import { PageHeading } from "../ui/page-heading";
import Link from "next/link";
import { useMemo } from "react";
import { useI18n } from "@/lib/i18n";
import { useAdminAccess } from "./access";
import { AdminSection } from "./section";
import { DictionaryScreen } from "../skills/dictionary-screen";
import { AssessmentBank } from "../assessment/bank-editor";
import { IdentityAdministration } from "../identity/administration";
import { createSkillClient, createSkillAdminClient } from "@/modules/skills/adapters/http-client";
import { createAssessmentAdminClient } from "@/modules/assessment/adapters/http-client";
import { createIdentityAdminClient } from "@/modules/identity/adapters/admin-client";
import { createAccessRequestClient } from "@/modules/identity/adapters/access-requests-client";
import { createImportAdminClient } from "@/modules/ingestion/adapters/http-client";
import { createFeedAdminClient } from "@/modules/ingestion/adapters/feed-client";
import { createTaskReplayClient } from "@/modules/operations/adapters/replay-client";
import { createOperationsClient } from "@/modules/operations/adapters/http-client";
import { ImportAdministration } from "../ingestion/administration";
import { OperationsAdministration } from "../operations/administration";
import { CourseLinkChecks } from "../learning/link-checks";
import { AiRecipientAdministration } from "./ai-recipients";
import { AiUsageReport } from "./ai-usage";
import { JobTranslationAdministration } from "../jobs/translation-admin";
import { SourceReportAdministration } from "../jobs/source-report-admin";
import { EmployerCheckAdministration } from "../jobs/employer-check-admin";
import { CourseTranslationAdministration } from "../learning/course-translation-admin";
import {
  createCourseClient,
  createLearningAdminClient,
} from "@/modules/learning/adapters/http-client";
import {
  createCatalogClient,
  createCatalogTranslationClient,
  createEmployerPostingClient,
  createSourceReportAdminClient,
} from "@/modules/jobs/adapters/http-client";
import { createRecipientClient, createUsageClient } from "@/modules/gateway/adapters/http-client";
import { createCourseLinkClient } from "@/modules/course-links/adapters/http-client";
/** Deployment composition only; each screen consumes an independently replaceable client port. */
export function AdminWorkspace() {
  if (process.env.NEXT_PUBLIC_IDENTITY_ENABLED !== "true") return <AdminScreen />;
  return <PrivateAdminWorkspace />;
}
function PrivateAdminWorkspace() {
  const { t } = useI18n();
  const { access, verify: isAdmin, fetcher } = useAdminAccess();
  const {
    client,
    feedClient,
    operations,
    replay,
    deletion,
    skills,
    skillAdmin,
    bank,
    identity,
    accessRequests,
    courseLinks,
    aiRecipients,
    aiUsage,
    catalog,
    jobTranslations,
    employerPosting,
    sourceReports,
    courses,
    learningAdmin,
  } = useMemo(
    () => ({
      client: createImportAdminClient(fetcher),
      feedClient: createFeedAdminClient(fetcher),
      operations: createOperationsClient(fetcher),
      replay: createTaskReplayClient(fetcher),
      deletion: createDeletionAdminClient(fetcher),
      skills: createSkillClient(fetcher),
      skillAdmin: createSkillAdminClient(fetcher),
      bank: createAssessmentAdminClient(fetcher),
      identity: createIdentityAdminClient(fetcher),
      accessRequests: createAccessRequestClient(fetcher),
      courseLinks: createCourseLinkClient(fetcher),
      aiRecipients: createRecipientClient(fetcher),
      aiUsage: createUsageClient(fetcher),
      catalog: createCatalogClient(fetcher),
      jobTranslations: createCatalogTranslationClient(fetcher),
      employerPosting: createEmployerPostingClient(fetcher),
      sourceReports: createSourceReportAdminClient(fetcher),
      courses: createCourseClient(fetcher),
      learningAdmin: createLearningAdminClient(fetcher),
    }),
    [fetcher],
  );
  return (
    <>
      <PageHeading
        eyebrow={t("ADMINISTRATION")}
        title={t("Review content and operate the workspace.")}
        description={t(
          "Manage reviewed skills, assessment versions, invitations and allowances alongside authorized sources and task recovery.",
        )}
      />
      {access === "checking" && <p role="status">{t("Checking administrator access…")}</p>}
      {access === "denied" && (
        <p>
          {t("Administration requires a current administrator session.")}{" "}
          <Link href="/account/">{t("Open account and privacy")}</Link>
        </p>
      )}
      {access === "unavailable" && (
        <p role="alert">
          {t(
            "Administrator access could not be verified. Retry when the identity service is available.",
          )}
        </p>
      )}
      {access !== "allowed" && access !== "checking" && (
        <button className="button secondary" onClick={() => void isAdmin()}>
          {t("Check administrator access again")}
        </button>
      )}
      {access === "allowed" && (
        <>
          <AdminSection title={t("Skills and aliases")}>
            <DictionaryScreen client={skills} adminClient={skillAdmin} isAdmin={isAdmin} embedded />
          </AdminSection>
          <AdminSection title={t("Assessment questions and rubrics")}>
            <AssessmentBank client={bank} skills={skills} />
          </AdminSection>
          <AdminSection title={t("Job translations")}>
            <JobTranslationAdministration catalog={catalog} translations={jobTranslations} />
          </AdminSection>
          <AdminSection title={t("Employer posting checks")}>
            <EmployerCheckAdministration catalog={catalog} client={employerPosting} />
          </AdminSection>
          <AdminSection title={t("Job source reports")}>
            <SourceReportAdministration client={sourceReports} />
          </AdminSection>
          <AdminSection title={t("Course translations")}>
            <CourseTranslationAdministration courses={courses} admin={learningAdmin} />
          </AdminSection>
          <AdminSection title={t("Invitations and allowances")}>
            <IdentityAdministration client={identity} accessRequests={accessRequests} />
          </AdminSection>
          <AdminSection title={t("AI recipients")}>
            <AiRecipientAdministration client={aiRecipients} />
          </AdminSection>
          <AdminSection title={t("AI usage and estimated spend")}>
            <AiUsageReport client={aiUsage} />
          </AdminSection>
          <AdminSection title={t("Course link observations")}>
            <CourseLinkChecks client={courseLinks} />
          </AdminSection>
          <OperationsAdministration client={operations} replayClient={replay} isAdmin={isAdmin} />
          <DeletionAdministration client={deletion} isAdmin={isAdmin} />
          <ImportAdministration client={client} feedClient={feedClient} isAdmin={isAdmin} />
        </>
      )}
    </>
  );
}
