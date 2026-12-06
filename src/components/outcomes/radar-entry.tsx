"use client";
import { createCatalogClient, createBookmarkClient } from "@/modules/jobs/adapters/http-client";
import { createRadarClient } from "@/modules/outcomes/adapters/http-client";
import { createSkillClient } from "@/modules/skills/adapters/http-client";
import { RadarScreen } from "./radar-screen";
const catalog = createCatalogClient(),
  bookmarks = createBookmarkClient(),
  radar = createRadarClient(),
  skills = createSkillClient();
export function RadarWorkspace() {
  return <RadarScreen catalog={catalog} bookmarks={bookmarks} radar={radar} skills={skills} />;
}
