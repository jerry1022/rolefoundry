"use client";
import { createOutcomeClient } from "@/modules/outcomes/adapters/http-client";
import { createApplicationClient } from "@/modules/applications/adapters/http-client";
import { OutcomesScreen } from "./outcomes-screen";
const outcomes = createOutcomeClient(),
  applications = createApplicationClient();
export function OutcomesWorkspace() {
  return <OutcomesScreen client={outcomes} applications={applications} />;
}
