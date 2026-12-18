export const retryRows = [
  ["A", 0],
  ["B", 4],
  ["A", 9],
] as const;

// Mirror the example's integer inputs. Both traces process the same prefix.
function trace(fixed: boolean) {
  const seen = new Map<string, number>();
  return retryRows.map(([key, value]) => {
    if (fixed ? !seen.has(key) : !seen.get(key)) seen.set(key, value);
    return {
      A: seen.get("A"),
      B: seen.get("B"),
      total: [...seen.values()].reduce((a, b) => a + b, 0),
    };
  });
}
export const originalTrace = trace(false);
export const fixedTrace = trace(true);
