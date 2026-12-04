"use client";
import { createProjectClient, createPacketClient } from "@/modules/outcomes/adapters/http-client";
import { createSkillClient } from "@/modules/skills/adapters/http-client";
import { createHttpProfileClient } from "@/modules/profile/adapters/http-client";
import { createCourseClient } from "@/modules/learning/adapters/http-client";
import { ProjectsScreen } from "./projects-screen";
const client = createProjectClient(),
  packets = createPacketClient(),
  skills = createSkillClient(),
  profile = createHttpProfileClient(),
  courses = createCourseClient();
export function ProjectsWorkspace() {
  return (
    <ProjectsScreen
      client={client}
      packets={packets}
      skills={skills}
      profile={profile}
      courses={courses}
    />
  );
}
