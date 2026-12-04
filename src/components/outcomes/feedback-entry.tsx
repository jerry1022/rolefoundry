"use client";
import { createFeedbackClient } from "@/modules/outcomes/adapters/http-client";
import { FeedbackScreen } from "./feedback-screen";
const client = createFeedbackClient();
export function FeedbackWorkspace() {
  return <FeedbackScreen client={client} />;
}
