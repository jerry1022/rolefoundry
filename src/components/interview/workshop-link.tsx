import { lessonRetakeCriteria } from "@/lib/course-lesson-practice";
import { msg, useI18n } from "@/lib/i18n";
import {
  agentEvaluationPracticeHref,
  llmRegressionPracticeHref,
  promptBenchmarkHref,
  vllmBenchmarkPracticeHref,
} from "@/modules/learning/course-links";
import { ragPortfolioPathHref } from "@/modules/learning/rag-portfolio-path";
import type { interviewPracticeWorkshop } from "@/modules/interview/next-actions";
import {
  warmupPracticeReturnFragment,
  type PracticeSource,
} from "@/modules/interview/practice-portfolio";
import { GuardedLink as Link } from "../ui/navigation-guard";

const workshops = {
  prompt: { path: promptBenchmarkHref, label: msg("Compare three prompts on ten tickets") },
  inference: {
    path: vllmBenchmarkPracticeHref,
    label: msg("Compare LLM inference configurations"),
  },
  rag: { path: ragPortfolioPathHref, label: msg("Build a RAG portfolio project") },
  regression: {
    path: llmRegressionPracticeHref,
    label: msg("Practice LLM regression testing"),
  },
  agent: { path: agentEvaluationPracticeHref, label: msg("Practice evaluating AI agents") },
};

export const workshopPracticePrompts = {
  prompt: lessonRetakeCriteria["prompt-iteration"],
  inference: lessonRetakeCriteria["inference-benchmark"],
  rag: msg(
    "Compare the same six questions before and after reranking. Use your results and one failure case in your next answer.",
  ),
  regression: msg("Compare two prompt versions and bring one release check back to this question."),
  agent: msg(
    "Check four fictional agent traces and take one regression test idea back to this question.",
  ),
};

export function InterviewWorkshopLink({
  workshop,
  source,
  className = "text-link",
}: {
  workshop: NonNullable<ReturnType<typeof interviewPracticeWorkshop>>;
  source?: PracticeSource | null;
  className?: string;
}) {
  const { t } = useI18n();
  const { path, label } = workshops[workshop];
  return (
    <Link
      className={className}
      href={source ? `${path}#${warmupPracticeReturnFragment(source)}` : path}
      prefetch={false}
      target="_blank"
      rel="noopener noreferrer"
    >
      {t(label)}
      <span className="sr-only"> · {t("Opens in a new tab")}</span>
    </Link>
  );
}
