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
