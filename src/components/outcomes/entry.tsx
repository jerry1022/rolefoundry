"use client";
import { createPacketClient } from "@/modules/outcomes/adapters/http-client";
import { createSkillClient } from "@/modules/skills/adapters/http-client";
import { createResumeClient } from "@/modules/resume/adapters/http-client";
import { createApplicationClient } from "@/modules/applications/adapters/http-client";
import { PreparationScreen } from "./preparation-screen";
const packets = createPacketClient(),
  skills = createSkillClient(),
  resumes = createResumeClient(),
  applications = createApplicationClient();
export function PreparationWorkspace() {
  return (
    <PreparationScreen
      packets={packets}
      skills={skills}
      resumes={resumes}
      applications={applications}
    />
  );
}
