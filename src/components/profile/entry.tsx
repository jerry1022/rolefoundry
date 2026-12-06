"use client";
import { SkillsScreen } from "../demo/skills";
import { ProfileScreen } from "./profile-screen";
import { createHttpProfileClient } from "@/modules/profile/adapters/http-client";
import { createSkillClient } from "@/modules/skills/adapters/http-client";
import { createBrowserTransport } from "@/modules/platform/browser-http";
import {
  learningPracticePortfolioSchema,
  type LearningPracticeSource,
} from "@/modules/learning/practice-portfolio";
import {
  practicePortfolioSchema,
  type PracticeSource,
} from "@/modules/interview/practice-portfolio";
const request = createBrowserTransport();
async function practicePortfolio(source: PracticeSource) {
  return practicePortfolioSchema.parse(
    (
      await request(
        `interviews/${encodeURIComponent(source.sessionId)}/practice/${source.taskIndex}/portfolio`,
      )
    ).data,
  );
}
async function learningPortfolio({ planId, referenceId }: LearningPracticeSource) {
  return learningPracticePortfolioSchema.parse(
    (await request(`learning-plans/${planId}/practice/${referenceId}/portfolio`)).data,
  );
}
const dictionary = createSkillClient();
const client = createHttpProfileClient();
export function SkillsWorkspace() {
  return process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" ? (
    <ProfileScreen
      client={client}
      dictionary={dictionary}
      practicePortfolio={practicePortfolio}
      learningPortfolio={learningPortfolio}
    />
  ) : (
    <SkillsScreen />
  );
}
