"use client";
import { SkillsScreen } from "../demo/skills";
import { ProfileScreen } from "./profile-screen";
import { createHttpProfileClient } from "@/modules/profile/adapters/http-client";
import { createSkillClient } from "@/modules/skills/adapters/http-client";
import { createBrowserTransport } from "@/modules/platform/browser-http";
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
const dictionary = createSkillClient();
const client = createHttpProfileClient();
export function SkillsWorkspace() {
  return process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" ? (
    <ProfileScreen client={client} dictionary={dictionary} practicePortfolio={practicePortfolio} />
  ) : (
    <SkillsScreen />
  );
}
