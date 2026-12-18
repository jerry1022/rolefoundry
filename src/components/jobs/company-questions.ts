import type { Skill } from "@/modules/skills/catalog";

export function companyQuestion(skill: Skill, t: (key: string) => string): string {
  switch (skill) {
    case "python":
      return t(
        "Your Python import has to restart halfway through a large CSV. How would you prevent duplicate rows and test the restart?",
      );
    case "sql":
      return t(
        "Joining orders to payments doubled revenue in a report. How would you find the extra rows and verify the corrected total?",
      );
    case "prompting":
      return t(
        "A support assistant invents refund rules when a policy is missing. How would you revise its instructions and check that it still answers valid questions?",
      );
    case "rag":
      return t(
        "A search assistant cites an outdated policy. How would you tell whether retrieval or generation caused the mistake?",
      );
    case "evaluation":
      return t(
        "A model improves its average score but gets more billing questions wrong. What would you measure before releasing it?",
      );
    case "agents":
      return t(
        "A booking tool times out after the customer clicks confirm. How would your agent check the result before trying again?",
      );
    case "automation":
      return t(
        "A nightly workflow fails after sending half its reminders. How would you resume it and prove nobody received two?",
      );
    case "product":
      return t(
        "An AI writing tool speeds up first drafts but increases review time. What experiment would tell you whether to expand the rollout?",
      );
    case "content":
      return t(
        "Two AI summaries of the same policy disagree. How would you rewrite the summary and verify that readers understand the exceptions?",
      );
  }
}
