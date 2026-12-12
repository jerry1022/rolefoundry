export const promptCourse = {
  path: "/courses/chatgpt-prompt-eng",
  title: "ChatGPT Prompt Engineering for Developers",
} as const;

/** Fixed English examples and authored predictions, never presented as measured model outputs. */
export const promptCases = [
  ["No one on my team can sign in. We have no alternate login.", "B"],
  ["Please add a compact view for smaller screens.", "O"],
  ["I was locked out, but the reset worked. I can sign in now.", "F"],
  ["Today’s upload fails. We can still import the same file by email.", "O"],
  ["The status page says fixed. We still cannot open any project.", "B"],
  ["The new patch restored every missing comment. Thanks!", "F"],
  ["The search filter is slow but it returns the right results.", "O"],
  ["We could work around it yesterday. Today all routes fail and work has stopped.", "B"],
  ["Yesterday every export failed. I retried and all exports work again.", "F"],
  ["The export button is broken. The keyboard shortcut still works.", "O"],
] as const;

export type PromptLabel = (typeof promptCases)[number][1];
export const promptVariants = [
  {
    id: "A",
    prompt: "Classify the ticket as B (blocked), O (open) or F (fixed). Return one letter.",
    predictions: "BOFBOFOBBO",
  },
  {
    id: "B",
    prompt:
      "Return B if work stops, O for other open requests, or F for fixed. Use one letter and prioritize the stated status.",
    predictions: "BOFOFFOBFO",
  },
  {
    id: "C",
    prompt:
      "Read the latest user report. Return B if they cannot continue, F if they confirm recovery, otherwise O. If a failure remains, favor B. Use one letter.",
    predictions: "BOFBBFOBFB",
  },
] as const;

export function scorePredictions(input: string) {
  const values = input
    .trim()
    .toUpperCase()
    .split(/[\s,]+/);
  const labels = values.length === 1 ? [...values[0]] : values;
  if (labels.length !== promptCases.length || labels.some((label) => !/^[BOF]$/.test(label)))
    return null;
  const wrong: number[] = [],
    missed: number[] = [];
  promptCases.forEach(([, expected], index) => {
    if (labels[index] === expected) return;
    wrong.push(index + 1);
    if (expected === "B") missed.push(index + 1);
  });
  return { labels, correct: labels.length - wrong.length, wrong, missed };
}

export const scoredPrompts = promptVariants.map(({ id, prompt, predictions }) => ({
  id,
  prompt,
  ...scorePredictions(predictions)!,
}));
