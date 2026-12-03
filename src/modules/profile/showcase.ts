import { z } from "zod";
import { portfolioUrlSchema } from "./model";
import { skillSchema } from "../skills/catalog";
export const showcaseContent = z
  .object({
    title: z.string().trim().min(1).max(120),
    bio: z.string().trim().max(2000),
    skills: z.array(skillSchema).max(9),
    projects: z
      .array(
        z
          .object({
            title: z.string().trim().min(1).max(160),
            summary: z.string().trim().max(1000),
            url: portfolioUrlSchema,
          })
          .strict(),
      )
      .max(12),
  })
  .strict();
export const showcaseMutation = z
  .object({
    expectedRevision: z.number().int().nonnegative(),
    content: showcaseContent,
    publish: z.boolean(),
  })
  .strict();
export const showcaseSchema = z.object({
  revision: z.number().int().nonnegative(),
  content: showcaseContent.nullable(),
  published: z.boolean(),
  token: z.uuid().nullable(),
});
export type ShowcaseContent = z.infer<typeof showcaseContent>;
