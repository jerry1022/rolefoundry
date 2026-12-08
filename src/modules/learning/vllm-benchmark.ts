import { z } from "zod";

export const vllmResultMaxBytes = 1024 * 1024;

// Select only aggregate numerical metrics. Detailed inputs, outputs, URLs and metadata
// may be present in the source file and are never carried into the portfolio evidence.
const resultSchema = z.object({
  p95_ttft_ms: z.number().positive(),
  output_throughput: z.number().positive(),
  completed: z.number().int().positive(),
  failed: z.number().int().nonnegative().optional(),
});

export type VllmRun = z.infer<typeof resultSchema>;
export function parseVllmRun(raw: string) {
  return resultSchema.safeParse(JSON.parse(raw)).data;
}

export function meetsVllmLimits(
  result: { latency: number; quality: number },
  limits: { latency: number; quality: number },
) {
  return result.latency <= limits.latency && result.quality >= limits.quality;
}
