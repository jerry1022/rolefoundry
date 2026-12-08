export const workSamplePortfolioHref = "/skills/?draft=work-sample#capability-evidence";
export const workSamplePortfolioSignInHref = "/account/?returnWorkSample=1";
export const ragBenchmarkPortfolioHref = "/skills/?draft=rag-benchmark#capability-evidence";
export const ragBenchmarkPortfolioSignInHref = "/account/?returnWorkSample=rag-benchmark";

export function workSamplePortfolioKind(search: string) {
  const params = new URLSearchParams(search);
  if (params.size !== 1) return undefined;
  const draft = params.get("draft");
  return draft === "work-sample" || draft === "rag-benchmark" ? draft : undefined;
}
