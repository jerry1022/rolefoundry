export const workSamplePortfolioHref = "/skills/?draft=work-sample#capability-evidence";
export const workSamplePortfolioSignInHref = "/account/?returnWorkSample=1";

export const workshopPortfolioRoutes = {
  "ai-product-pilot": {
    href: "/skills/?draft=ai-product-pilot#capability-evidence",
    signIn: "/account/?returnWorkSample=ai-product-pilot",
  },
  "rag-benchmark": {
    href: "/skills/?draft=rag-benchmark#capability-evidence",
    signIn: "/account/?returnWorkSample=rag-benchmark",
  },
  "agent-evaluation": {
    href: "/skills/?draft=agent-evaluation#capability-evidence",
    signIn: "/account/?returnWorkSample=agent-evaluation",
  },
  "vllm-benchmark": {
    href: "/skills/?draft=vllm-benchmark#capability-evidence",
    signIn: "/account/?returnWorkSample=vllm-benchmark",
  },
  "structured-output": {
    href: "/skills/?draft=structured-output#capability-evidence",
    signIn: "/account/?returnWorkSample=structured-output",
  },
} as const;
export type WorkshopPortfolioKind = keyof typeof workshopPortfolioRoutes;

export function isWorkshopPortfolioKind(value: string | null): value is WorkshopPortfolioKind {
  return value !== null && Object.hasOwn(workshopPortfolioRoutes, value);
}

export function workSamplePortfolioKind(search: string) {
  const params = new URLSearchParams(search);
  if (params.size !== 1) return undefined;
  const draft = params.get("draft");
  return draft === "work-sample" || isWorkshopPortfolioKind(draft) ? draft : undefined;
}
