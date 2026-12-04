import { z } from "zod";
import { portfolioUrlSchema } from "../profile/model";
const ids = (max: number) =>
  z
    .array(z.uuid().transform((v) => v.toLowerCase()))
    .max(max)
    .refine((v) => new Set(v).size === v.length)
    .transform((v) => [...v].sort());
export const shareInputSchema = z
  .object({
    packetId: z.uuid(),
    publicName: z
      .string()
      .trim()
      .max(100)
      .refine((v) => !/[\x00-\x1f\x7f]/.test(v)),
    factIds: ids(10),
    projectIds: ids(3),
    projectRevisions: z.record(z.uuid(), z.number().int().positive()),
    publishConsent: z.literal(true),
  })
  .strict()
  .refine(
    (v) =>
      v.factIds.length + v.projectIds.length > 0 &&
      Object.keys(v.projectRevisions).length === v.projectIds.length &&
      v.projectIds.every((id) => Object.hasOwn(v.projectRevisions, id)),
  );
export type ShareInput = z.infer<typeof shareInputSchema>;
export const publicEvidenceSchema = z
  .object({
    publicName: z.string().max(100),
    title: z.string().max(200),
    company: z.string().max(200),
    facts: z
      .array(
        z
          .object({
            text: z.string().max(4000),
            kind: z.string(),
            state: z.enum(["completed", "in-progress", "learning", "unspecified"]),
          })
          .strict(),
      )
      .max(10),
    projects: z
      .array(
        z
          .object({ title: z.string().max(200), url: portfolioUrlSchema, completed: z.boolean() })
          .strict(),
      )
      .max(3),
  })
  .strict();
export type PublicEvidence = z.infer<typeof publicEvidenceSchema>;
export const evidenceShareSchema = z
  .object({
    id: z.uuid(),
    ownerId: z.uuid(),
    revision: z.number().int().positive(),
    input: shareInputSchema,
    payload: publicEvidenceSchema,
    publishedAt: z.string(),
    expiresAt: z.string(),
    revokedAt: z.string().nullable(),
  })
  .strict();
export type EvidenceShare = z.infer<typeof evidenceShareSchema>;
export const sharePageSchema = z
  .object({ ownerId: z.uuid(), data: z.array(evidenceShareSchema).max(20) })
  .strict();
export type SharePage = z.infer<typeof sharePageSchema>;
export const shareResultSchema = z
  .object({
    share: evidenceShareSchema,
    token: z
      .string()
      .regex(/^[A-Za-z0-9_-]{43}$/)
      .nullable(),
  })
  .strict();
export type ShareResult = z.infer<typeof shareResultSchema>;
export const publicShareSchema = publicEvidenceSchema
  .extend({ publishedAt: z.string(), expiresAt: z.string() })
  .strict();
export type PublicShare = z.infer<typeof publicShareSchema>;
export const publicTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
