import { ragStarterDataset } from "@/lib/rag-starter-dataset";

export function invitationText(t: (key: string) => string) {
  return {
    heading: t("Want feedback on your own answers?"),
    description: t(
      "Request a workspace invitation to practice five questions. When AI feedback is available, you can review your consent and allowance before generating a report.",
    ),
    cost: t("Applying for access is free. Extra report credits are optional where offered."),
    action: t("Request workspace access"),
  };
}

// Only the public sample's strings cross the server/client boundary.
export function sampleText(t: (key: string) => string) {
  return {
    review: {
      cases: ragStarterDataset("", t).cases,
      heading: t("Five out of six passed. Which answer got worse?"),
      hint: t(
        "Compare two fictional runs on the same questions. Select a row to inspect the cited passages. The last question has no source, so abstaining is correct.",
      ),
      baseline: t("Baseline"),
      reranked: t("Reranked"),
      supported: t("Has support"),
      unsupported: t("No support"),
      abstained: t("Abstained"),
      subject: t("Question topic"),
      camera: t("Camera loan"),
      audio: t("Audio loan"),
      desk: t("Pickup location"),
      proof: t("Pickup documents"),
      closed: t("After-hours return"),
      lost: t("Replacement fee"),
      regressed: t(
        "You found the regression. The new citation gives the audio kit’s seven-day limit for a camera that can only be borrowed for three days.",
      ),
      improved: t(
        "This answer improved. Look for a previously supported answer that lost its evidence.",
      ),
      unchanged: t("This result stayed the same. Try a row where the outcome changed."),
      none: t("No citation. The source documents give no replacement fee."),
      stronger: t("A more specific interview answer"),
      answer: t(
        "I would hold the six questions fixed and check each citation against its passage. In this example, reranking raised the pass count from four to five. Two answers improved, but the camera answer now cites the audio policy. I would check whether the camera passage was retrieved, then compare its rank before and after reranking.",
      ),
      share: t("Copy the six-question challenge link"),
      copied: t("Public challenge link copied without your selection."),
      manual: t("Copy this public link"),
      reset: t("Clear the selected row"),
      talk: t("Discuss this lesson on DeepLearning.AI"),
    },
    invitation: invitationText(t),
    duration: t("{minutes} minutes"),
    title: t("Sample interview feedback"),
    summary: t(
      "Read a fictional interview answer, the feedback it supports, and a practice task you could do next.",
    ),
    interview: t("Mock interview"),
    question: t("How would you debug a RAG answer with the wrong citation?"),
    answerLabel: t("Fictional answer"),
    answer: t(
      "I would compare each citation with the chunks the model saw. If the supporting passage is missing, I would investigate retrieval. If it is already in the context, I would check how the answer used it.",
    ),
    strengthLabel: t("Observed strength"),
    strength: t(
      "Checking which chunks reached the model helps separate a retrieval failure from an answer-generation failure.",
    ),
    improveLabel: t("What to strengthen"),
    improve: t(
      "The answer names two possible causes. Add a fixed set of questions, a baseline, and a way to decide if each citation supports the answer.",
    ),
    taskLabel: t("Practice this improvement"),
    newTab: t("Opens in a new tab"),
    task: t(
      "Run the same six questions before and after reranking. Keep the retrieved passages and mark whether each citation supports the answer. Bring one failure back to your next answer.",
    ),
    worksheet: t("Open the RAG benchmark worksheet"),
    warmup: t("Start a guest warm-up"),
  };
}
