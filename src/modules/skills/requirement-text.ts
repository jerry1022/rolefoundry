/** Keep a circled list marker separate from adjacent skills when NFKC folds ① to 1. */
export function normalizeRequirementText(value: string) {
  return value.replace(/^(\s*)[①-⑳]/u, "$1•").normalize("NFKC");
}
