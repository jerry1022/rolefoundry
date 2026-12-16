import { rolePractice } from "./role-practice";
import { caseStudies } from "./case-studies";
import { roleLabs } from "./role-labs";
import { roleFinder } from "./role-finder";
import { challenges } from "./challenges";
import { courseTrails } from "./course-trails";
import { practiceReview } from "./practice-review";
import { accessRequests } from "./access-requests";
import { warmup } from "./warmup";
import { interviewFeedback } from "./interview-feedback";
import { radar } from "./radar";
import { daily } from "./daily";
import { publicRole } from "./public-role";
import { landing } from "./landing";
import { evidenceSharing } from "./evidence-sharing";
import { portfolioProjects } from "./portfolio-projects";
import { outcomeAnalytics } from "./outcome-analytics";
import { outcomes } from "./outcomes";
import { career } from "./career";
import { interview } from "./interview";
import { account } from "./account";
import { admin } from "./admin";
import { applications } from "./applications";
import { architecture } from "./architecture";
import { assessmentMatching } from "./assessment-matching";
import { catalog } from "./catalog";
import { common } from "./common";
import { dashboard } from "./dashboard";
import { errors } from "./errors";
import { ingestionAdmin } from "./ingestion-admin";
import { learning } from "./learning";
import { learningWorkspace } from "./learning-workspace";
import { operationsAdmin } from "./operations-admin";
import { profile } from "./profile";
import { profileWorkspace } from "./profile-workspace";
import { resume } from "./resume";
import { resumeTracking } from "./resume-tracking";
import { shell } from "./shell";
import type { Messages } from "../zh-TW/types";
import { vocabulary } from "./vocabulary";

/**
 * One file per product area keeps translation reviews small. Add a section here when a new
 * screen is localized; `npm run i18n:check` rejects missing, unused and duplicate keys.
 */
export const jaSections = {
  practiceReview,
  accessRequests,
  warmup,
  landing,
  publicRole,
  daily,
  radar,
  interviewFeedback,
  evidenceSharing,
  portfolioProjects,
  outcomeAnalytics,
  outcomes,
  career,
  interview,
  vocabulary,
  common,
  shell,
  catalog,
  dashboard,
  profile,
  learning,
  challenges,
  courseTrails,
  roleFinder,
  roleLabs,
  rolePractice,
  caseStudies,
  learningWorkspace,
  resume,
  applications,
  resumeTracking,
  admin,
  account,
  architecture,
  assessmentMatching,
  profileWorkspace,
  operationsAdmin,
  ingestionAdmin,
  errors,
} satisfies Record<string, Messages>;

export const ja: Messages = Object.assign({}, ...Object.values(jaSections));
