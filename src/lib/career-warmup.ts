import { msg } from "./i18n";
import type { CareerPathId } from "./career-paths";

export const careerWarmup = {
  "ai-llm-applications": [
    msg(
      "A document assistant cites the right page but gives the wrong answer. How would you isolate the failed step?",
    ),
    msg(
      "Your team wants quicker replies without losing accurate citations. Which change would you test first, and what would you measure?",
    ),
    msg(
      "A customer asks a question the documents cannot answer. What should the assistant do, and how would you test that behavior?",
    ),
  ],
  "machine-learning": [
    msg(
      "A model looks strong in validation but misses recent cases. How would you check the split and recreate the failure?",
    ),
    msg(
      "You have a simple baseline and a slower model with slightly better accuracy. What evidence would justify the slower model?",
    ),
    msg(
      "An important class is rare. How would you choose a decision threshold and explain the cost of each error?",
    ),
  ],
  "data-analytics-science": [
    msg(
      "Orders rose after a launch but revenue stayed flat. Which breakdown would you inspect first, and why?",
    ),
    msg(
      "Two dashboards disagree on active users. How would you reconcile their definitions and verify the corrected number?",
    ),
    msg(
      "A small experiment shows a lift in conversion. What would you check before recommending a wider rollout?",
    ),
  ],
  "data-engineering": [
    msg(
      "A daily import failed halfway through. How would you replay it and show that no order was counted twice?",
    ),
    msg(
      "A source changes a column type without notice. Which checks would catch the change, and how would you protect downstream reports?",
    ),
    msg(
      "Events can arrive a day late. How would you balance fresh results with complete daily totals?",
    ),
  ],
  "mlops-platform": [
    msg(
      "A rollout doubles tail latency while average latency barely moves. What would you inspect and when would you roll back?",
    ),
    msg(
      "Training runs disagree despite using the same code. Which artifacts would you pin to reproduce a run?",
    ),
    msg(
      "True labels arrive weeks later. Which early signals would you monitor, and how would you check for false alarms?",
    ),
  ],
  "computer-vision-edge": [
    msg(
      "A product inspection model misses defects under different lighting. How would you build a test set to isolate the cause?",
    ),
    msg(
      "An image classifier is too slow on the target device. How would you compare lower resolution with a smaller model?",
    ),
    msg(
      "Annotators disagree on partially visible objects. What labeling rule would you propose, and how would you test consistency?",
    ),
  ],
  "ai-product-consulting": [
    msg(
      "A client wants an AI assistant. How would you identify a task worth automating and compare it with a simpler solution?",
    ),
    msg(
      "People use a new writing assistant but spend longer editing. Which evidence would help you decide whether to expand the pilot?",
    ),
    msg(
      "Engineering and support disagree about launch readiness. How would you turn their concerns into acceptance criteria and a release decision?",
    ),
  ],
  "ai-automation-operations": [
    msg(
      "An invoice workflow encounters a missing amount. Where should automation stop, and what should a reviewer see?",
    ),
    msg(
      "A retry creates duplicate customer tickets. How would you prevent repeats and verify that every request is still handled?",
    ),
    msg(
      "A workflow saves staff time but sends more items for manual correction. How would you measure its net benefit?",
    ),
  ],
  "ai-research": [
    msg(
      "A published result is difficult to reproduce. Which assumptions would you verify first, and what would you report?",
    ),
    msg(
      "Your method improves one benchmark but uses more compute. How would you design a fair comparison?",
    ),
    msg(
      "An ablation contradicts your hypothesis. How would you rule out an implementation issue and revise your claim?",
    ),
  ],
  "ai-design-content": [
    msg(
      "An AI editor changes the intended meaning of a sentence. How would you design the review and undo experience?",
    ),
    msg(
      "A team wants a more consistent brand voice in generated copy. How would you test examples with different audiences?",
    ),
    msg(
      "Users struggle to tell which parts of a draft were generated. What would you change and how would you test accessibility?",
    ),
  ],
} as const satisfies Record<CareerPathId, readonly [string, string, string]>;
