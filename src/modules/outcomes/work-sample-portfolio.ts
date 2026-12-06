export const workSamplePortfolioHref = "/skills/?draft=work-sample#capability-evidence";
export const workSamplePortfolioSignInHref = "/account/?returnWorkSample=1";

export function workSamplePortfolioRequested(search: string) {
  const params = new URLSearchParams(search);
  return params.size === 1 && params.get("draft") === "work-sample";
}
