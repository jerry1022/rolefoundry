import { msg } from "./i18n";
import type { CareerPathId } from "./career-paths";
import {
  aiProductPilotHref,
  dataPipelineReplayHref,
  mlMonitoringPracticeHref,
  promptBenchmarkHref,
  sqlJoinPracticeHref,
  vllmBenchmarkPracticeHref,
} from "@/modules/learning/course-links";
import {
  courseWorkSamplePageHref,
  courseWorkSamples,
} from "@/modules/learning/course-work-samples";

type CareerPrompt = { question: string; hint: string; course: string; exercise?: string };

export const careerWarmup: Record<
  CareerPathId,
  readonly [CareerPrompt, CareerPrompt, CareerPrompt]
> = {
  "ai-llm-applications": [
    {
      question: msg(
        "A document assistant cites the right page but gives the wrong answer. How would you isolate the failed step?",
      ),
      hint: msg(
        "Trace one wrong answer from the retrieved passage to the final claim. Point to the first unsupported sentence.",
      ),
      course: courseWorkSamples["advanced-rag-pipeline"].search,
      exercise: courseWorkSamplePageHref("advanced-rag-pipeline"),
    },
    {
      question: msg(
        "Your team wants quicker replies without losing accurate citations. Which change would you test first, and what would you measure?",
      ),
      hint: msg(
        "Time the same questions before and after one change. Compare slow requests and count citations that still support the answer.",
      ),
      course: "Fast & Efficient LLM Inference with vLLM",
      exercise: vllmBenchmarkPracticeHref,
    },
    {
      question: msg(
        "A customer asks a question the documents cannot answer. What should the assistant do, and how would you test that behavior?",
      ),
      hint: msg(
        "Pair an unanswerable question with a similar one that has a source. Show when to ask for clarification and when to answer.",
      ),
      course: "Safe and reliable AI via guardrails",
    },
  ],
  "machine-learning": [
    {
      question: msg(
        "A model looks strong in validation but misses recent cases. How would you check the split and recreate the failure?",
      ),
      hint: msg(
        "Draw a training cutoff, then compare error rates on older and newer records. Check whether any features used future data.",
      ),
      course: "Machine Learning in Production",
    },
    {
      question: msg(
        "You have a simple baseline and a slower model with slightly better accuracy. What evidence would justify the slower model?",
      ),
      hint: msg(
        "Use the same held-out cases. Report the extra correct decisions per thousand alongside added latency and cost.",
      ),
      course: "Machine Learning Specialization",
    },
    {
      question: msg(
        "An important class is rare. How would you choose a decision threshold and explain the cost of each error?",
      ),
      hint: msg(
        "Compare two thresholds on the same examples. Translate false alarms and misses into review effort and missed cases.",
      ),
      course: "Machine Learning Specialization",
    },
  ],
  "data-analytics-science": [
    {
      question: msg(
        "Orders rose after a launch but revenue stayed flat. Which breakdown would you inspect first, and why?",
      ),
      hint: msg(
        "Reconcile revenue with order count and average order value. Split by channel to look for a change in the sales mix.",
      ),
      course: courseWorkSamples["sql-analytics"].search,
      exercise: sqlJoinPracticeHref,
    },
    {
      question: msg(
        "Two dashboards disagree on active users. How would you reconcile their definitions and verify the corrected number?",
      ),
      hint: msg(
        "Agree on an activity event, time zone and unique user key. Show a user counted by only one dashboard.",
      ),
      course: courseWorkSamples["sql-analytics"].search,
      exercise: sqlJoinPracticeHref,
    },
    {
      question: msg(
        "A small experiment shows a lift in conversion. What would you check before recommending a wider rollout?",
      ),
      hint: msg(
        "Show the uncertainty around the lift and the smallest effect worth shipping. Name a metric that would stop the rollout.",
      ),
      course: courseWorkSamples["sql-analytics"].search,
    },
  ],
  "data-engineering": [
    {
      question: msg(
        "A daily import failed halfway through. How would you replay it and show that no order was counted twice?",
      ),
      hint: msg(
        "Replay the same batch twice. Compare distinct order IDs and revenue with the source after each run.",
      ),
      course: "Data Engineering",
      exercise: dataPipelineReplayHref,
    },
    {
      question: msg(
        "A source changes a column type without notice. Which checks would catch the change, and how would you protect downstream reports?",
      ),
      hint: msg(
        "Give one value that breaks the expected type. Show where it is isolated and which verified report stays available.",
      ),
      course: "Data Engineering",
      exercise: dataPipelineReplayHref,
    },
    {
      question: msg(
        "Events can arrive a day late. How would you balance fresh results with complete daily totals?",
      ),
      hint: msg(
        "Follow one late event through a provisional total and a correction. Explain how readers know when a day is final.",
      ),
      course: "Data Engineering",
    },
  ],
  "mlops-platform": [
    {
      question: msg(
        "A rollout doubles tail latency while average latency barely moves. What would you inspect and when would you roll back?",
      ),
      hint: msg(
        "Compare the 95th percentile by version and request size. State how long a breach must last before rollback.",
      ),
      course: "Machine Learning in Production",
      exercise: mlMonitoringPracticeHref,
    },
    {
      question: msg(
        "Training runs disagree despite using the same code. Which artifacts would you pin to reproduce a run?",
      ),
      hint: msg(
        "Save a data snapshot, split, seed and environment. Repeat the run and report how much the metric still varies.",
      ),
      course: courseWorkSamples["pytorch-classifier"].search,
    },
    {
      question: msg(
        "True labels arrive weeks later. Which early signals would you monitor, and how would you check for false alarms?",
      ),
      hint: msg(
        "Pick an early warning signal and a normal seasonal change. Check old alerts against labels once they arrive.",
      ),
      course: "Machine Learning in Production",
      exercise: mlMonitoringPracticeHref,
    },
  ],
  "computer-vision-edge": [
    {
      question: msg(
        "A product inspection model misses defects under different lighting. How would you build a test set to isolate the cause?",
      ),
      hint: msg(
        "Photograph the same parts under different lighting. Compare misses by lighting condition while keeping the camera fixed.",
      ),
      course: courseWorkSamples["pytorch-classifier"].search,
      exercise: courseWorkSamplePageHref("pytorch-classifier"),
    },
    {
      question: msg(
        "An image classifier is too slow on the target device. How would you compare lower resolution with a smaller model?",
      ),
      hint: msg(
        "Time both options on the device with the same images. Include the small objects each option misses.",
      ),
      course: courseWorkSamples["pytorch-classifier"].search,
      exercise: courseWorkSamplePageHref("pytorch-classifier"),
    },
    {
      question: msg(
        "Annotators disagree on partially visible objects. What labeling rule would you propose, and how would you test consistency?",
      ),
      hint: msg(
        "Show two borderline examples. Ask two reviewers to label them independently before and after revising the rule.",
      ),
      course: "Machine Learning in Production",
    },
  ],
  "ai-product-consulting": [
    {
      question: msg(
        "A client wants an AI assistant. How would you identify a task worth automating and compare it with a simpler solution?",
      ),
      hint: msg(
        "Estimate frequency and handling time for one task. Compare the assistant with a template on time saved and corrections.",
      ),
      course: "AI for Everyone",
      exercise: aiProductPilotHref,
    },
    {
      question: msg(
        "People use a new writing assistant but spend longer editing. Which evidence would help you decide whether to expand the pilot?",
      ),
      hint: msg(
        "Measure time to approved copy, including edits. Split new and experienced users and set a pilot exit criterion.",
      ),
      course: "AI for Everyone",
      exercise: aiProductPilotHref,
    },
    {
      question: msg(
        "Engineering and support disagree about launch readiness. How would you turn their concerns into acceptance criteria and a release decision?",
      ),
      hint: msg(
        "Write one test each team would accept. Name who decides when a failed case blocks release.",
      ),
      course: courseWorkSamples["feature-validation"].search,
      exercise: courseWorkSamplePageHref("feature-validation"),
    },
  ],
  "ai-automation-operations": [
    {
      question: msg(
        "An invoice workflow encounters a missing amount. Where should automation stop, and what should a reviewer see?",
      ),
      hint: msg(
        "Show a form missing its amount, the review screen and a safe restart after correction.",
      ),
      course: "Event-Driven Agentic Document Workflows",
    },
    {
      question: msg(
        "A retry creates duplicate customer tickets. How would you prevent repeats and verify that every request is still handled?",
      ),
      hint: msg(
        "Replay a timed-out request with the same identifier. Reconcile original requests with unique tickets and unresolved items.",
      ),
      course: "Agentic AI",
    },
    {
      question: msg(
        "A workflow saves staff time but sends more items for manual correction. How would you measure its net benefit?",
      ),
      hint: msg(
        "Count minutes saved and minutes spent on rework per hundred items. Include the cost of a serious error.",
      ),
      course: "AI for Everyone",
      exercise: aiProductPilotHref,
    },
  ],
  "ai-research": [
    {
      question: msg(
        "A published result is difficult to reproduce. Which assumptions would you verify first, and what would you report?",
      ),
      hint: msg(
        "Recreate the baseline with the reported split. List deviations from the paper and variation across runs.",
      ),
      course: courseWorkSamples["pytorch-classifier"].search,
      exercise: courseWorkSamplePageHref("pytorch-classifier"),
    },
    {
      question: msg(
        "Your method improves one benchmark but uses more compute. How would you design a fair comparison?",
      ),
      hint: msg(
        "Compare at equal compute budgets, then plot quality against cost. Explain where the preferred method changes.",
      ),
      course: "Machine Learning Specialization",
    },
    {
      question: msg(
        "An ablation contradicts your hypothesis. How would you rule out an implementation issue and revise your claim?",
      ),
      hint: msg(
        "Restore the removed component and rerun the baseline. State which part of the original claim the results still support.",
      ),
      course: courseWorkSamples["pytorch-classifier"].search,
      exercise: courseWorkSamplePageHref("pytorch-classifier"),
    },
  ],
  "ai-design-content": [
    {
      question: msg(
        "An AI editor changes the intended meaning of a sentence. How would you design the review and undo experience?",
      ),
      hint: msg(
        "Show an edit that changes a fact. Demonstrate how a reader spots it, rejects it and recovers the original.",
      ),
      course: "Safe and reliable AI via guardrails",
    },
    {
      question: msg(
        "A team wants a more consistent brand voice in generated copy. How would you test examples with different audiences?",
      ),
      hint: msg(
        "Give reviewers two anonymous drafts for each audience. Agree on a tone rubric and keep a counterexample.",
      ),
      course: "ChatGPT Prompt Engineering for Developers",
      exercise: promptBenchmarkHref,
    },
    {
      question: msg(
        "Users struggle to tell which parts of a draft were generated. What would you change and how would you test accessibility?",
      ),
      hint: msg(
        "Mark generated passages with text as well as color. Test finding and reviewing them with a keyboard and screen reader.",
      ),
      course: courseWorkSamples["feature-validation"].search,
      exercise: courseWorkSamplePageHref("feature-validation"),
    },
  ],
};
