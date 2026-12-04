import { z } from "zod";
import { resumeVersionSchema } from "../resume/model";

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((value) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value));
export const packetInputSchema = z
  .object({
    title: text(200).min(1),
    company: text(200),
    description: text(20000).min(30),
    resumeVersionId: z
      .uuid()
      .transform((value) => value.toLowerCase())
      .nullable(),
    locale: z.enum(["en", "zh-TW", "ja"]),
  })
  .strict();
export type PacketInput = z.infer<typeof packetInputSchema>;
export const packetChecks = ["source", "evidence", "letter", "destination"] as const;
export const packetEditSchema = z
  .object({
    expectedRevision: z.number().int().positive(),
    letter: text(12000),
    checked: z
      .array(z.enum(packetChecks))
      .max(packetChecks.length)
      .refine((value) => new Set(value).size === value.length),
  })
  .strict();
export type PacketEdit = z.infer<typeof packetEditSchema>;
export const packetSchema = z
  .object({
    id: z.uuid(),
    ownerId: z.uuid(),
    revision: z.number().int().positive(),
    input: packetInputSchema,
    resume: resumeVersionSchema.nullable(),
    letter: z.string().max(12000).nullable(),
    checked: z.array(z.enum(packetChecks)),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .strict();
export type ApplicationPacket = z.infer<typeof packetSchema>;
export const packetPageSchema = z
  .object({
    ownerId: z.uuid(),
    data: z.array(packetSchema).max(50),
  })
  .strict();
export type PacketPage = z.infer<typeof packetPageSchema>;
