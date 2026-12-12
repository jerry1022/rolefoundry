import { msg } from "./i18n";
import type { LearningCourse } from "@/modules/learning/model";
import { isReviewedDeepLearningCourse } from "@/modules/learning/role-resources";

// Original interview questions for the topic of each public course. These are independent
// of reviewed course translations and never substitute for the published exercise or title.
const questions: Readonly<Record<string, string>> = {
  "/courses/agentic-ai": msg(
    "Which decision did you leave to a person, and what did the workflow do when nobody replied?",
  ),
  "/specializations/ai-for-good": msg(
    "Who would your community pilot miss, and how would you compare it with a simpler service?",
  ),
  "/courses/jupyter-ai-coding-in-notebooks": msg(
    "Which AI suggestion did you discard after restarting the notebook and running every cell in order?",
  ),
  "/specializations/generative-ai-for-software-development": msg(
    "Which generated test would still pass with a bug, and how would you strengthen its assertion?",
  ),
  "/courses/agent-memory-building-memory-aware-agents": msg(
    "How did you check that a changed preference replaced the old one without erasing unrelated choices?",
  ),
  "/courses/building-agentic-rag-with-llamaindex": msg(
    "If an answer uses the wrong document set, how would you isolate a routing error from a retrieval error?",
  ),
  "/courses/nvidia-nat-making-agents-reliable": msg(
    "What in the trace distinguishes a successful empty result from a tool timeout?",
  ),
  "/courses/safe-and-reliable-ai-via-guardrails": msg(
    "Which legitimate request might your guardrail block, and how would you test for that mistake?",
  ),
  "/courses/build-with-andrew": msg(
    "What did someone struggle with in your prototype, and how would you check whether the change helped?",
  ),
  "/courses/advanced-retrieval-for-ai": msg(
    "When would you give up a better search ranking to keep response time low?",
  ),
  "/courses/multi-ai-agent-systems-with-crewai": msg(
    "When two agents disagreed, which evidence helped you choose an answer or escalate to a person?",
  ),
  "/courses/building-live-voice-agents-with-googles-adk": msg(
    "How did you check that an interruption stopped the old reply before the assistant read out a schedule?",
  ),
  "/courses/preprocessing-unstructured-data-for-llm-applications": msg(
    "Which detail was lost during conversion, and how might it change an answer based on the document?",
  ),
  "/courses/prompt-engineering-for-vision-models": msg(
    "How would you tell whether the change in your image came from one prompt edit or random variation?",
  ),
  "/courses/building-multimodal-search-and-rag": msg(
    "When did an image caption help search, and when did it point to the wrong image?",
  ),
  "/courses/ai-python-for-beginners": msg(
    "How would you measure the time a file script saves after counting the time spent fixing exceptions?",
  ),
  "/courses/building-your-own-database-agent": msg(
    "What small table would expose a generated SQL query that returns the right total for the wrong reason?",
  ),
  "/courses/chatgpt-prompt-eng": msg(
    "Which prompt performed best overall, and which single failure might still rule it out?",
  ),
  "/courses/embedding-models-from-architecture-to-implementation": msg(
    "Which query favored exact keywords over embeddings, and what made the difference?",
  ),
  "/courses/evaluating-and-improving-agentic-applications": msg(
    "When the model and a human disagreed on a grade, what would you review before changing the rubric?",
  ),
  "/courses/fast-and-efficient-llm-inference-with-vllm": msg(
    "Which serving configuration would you choose for live chat, and what workload would reverse your choice?",
  ),
  "/courses/ai-for-everyone": msg(
    "What result would convince you to stop an AI pilot and keep the existing process?",
  ),
  "/courses/microsoft-semantic-kernel": msg(
    "Which input could you remove from your plugin and still complete the team's task?",
  ),
  "/specializations/machine-learning": msg(
    "Where did your model lose to the baseline, and how would that affect a release decision?",
  ),
  "/courses/building-and-evaluating-data-agents": msg(
    "When three versions of a question led to different queries, which difference changed the business answer?",
  ),
  "/courses/chatgpt-building-system": msg(
    "What was the earliest check that could have stopped an error from spreading to later calls?",
  ),
  "/courses/ai-agents-for-image-and-video-generation": msg(
    "Which quality check could two reviewers score differently, and how would you make it repeatable?",
  ),
  "/specializations/data-analytics": msg(
    "What decision does your chart support, and which conclusion would go beyond the data?",
  ),
  "/courses/machine-learning-in-production": msg(
    "What change would trigger a rollback, and how would you rule out a faulty monitoring signal?",
  ),
  "/courses/ai-prompting-for-everyone": msg(
    "Which edit improved one output but made another worse, and how did you choose between them?",
  ),
  "/courses/building-applications-vector-databases": msg(
    "For a document outside the top three, how would you check whether indexing or ranking was responsible?",
  ),
  "/courses/building-multimodal-data-pipelines": msg(
    "How would you trace an incorrect extracted value back to its source image and extraction method?",
  ),
  "/specializations/data-engineering": msg(
    "What should stay the same after running the transformation twice, and which rows would you inspect first?",
  ),
  "/courses/generative-ai-for-everyone": msg(
    "Which draft would you send back for review even if it followed every formatting rule?",
  ),
  "/courses/spec-driven-development-with-coding-agents": msg(
    "Which acceptance case ruled out one design, and what constraint would make you reconsider it?",
  ),
  "/specializations/pytorch-for-deep-learning-professional-certificate": msg(
    "Which class suffered the most errors, and which examples would you examine before retraining?",
  ),
  "/courses/automated-testing-llmops": msg(
    "Which single regression would block a prompt release even if the average score improved?",
  ),
  "/courses/event-driven-agentic-document-workflows": msg(
    "Which field needed the most human corrections, and where would you add a review step?",
  ),
  "/courses/generative-ai-with-llms": msg(
    "At what usage level would fine-tuning be worth its extra cost, and which assumptions drive that estimate?",
  ),
  "/courses/pydantic-for-llm-workflows": msg(
    "Which response was valid JSON but unsuitable for routing, and what should happen to that ticket?",
  ),
  "/courses/building-evaluating-advanced-rag": msg(
    "When an answer lost its citation, did the relevant passage disappear from retrieval or from the final response?",
  ),
  "/courses/context-engineering": msg(
    "Which piece of context would you restore first after a task failed, and how would you test its effect?",
  ),
  "/courses/evaluating-ai-agents": msg(
    "How would you tell whether a higher pass rate came from the prompt change or from a lucky run?",
  ),
  "/courses/retrieval-augmented-generation": msg(
    "How would you score an answer that cites a real passage which does not support its main claim?",
  ),
};

export function courseFollowUp(course: LearningCourse): string | undefined {
  if (!isReviewedDeepLearningCourse(course)) return;
  const url = new URL(course.url);
  if (url.hostname !== "www.deeplearning.ai") return;
  return questions[url.pathname.replace(/\/$/, "")];
}
