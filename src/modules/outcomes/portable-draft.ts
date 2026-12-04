import { z } from "zod";
import { packetInputSchema, type PacketInput } from "./model";
export const portableDraftMaxBytes = 256 * 1024;
const portableDraftSchema = z
  .object({
    format: z.literal("rolefoundry-preparation-draft"),
    version: z.literal(1),
    target: packetInputSchema.omit({ resumeVersionId: true }).strict(),
    letter: z
      .string()
      .max(12000)
      .refine((value) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)),
  })
  .strict();
export type PortableDraft = z.infer<typeof portableDraftSchema>;
/** Whitelist editable content. No resume, owner/record ID, evidence or checklist state crosses this boundary. */
export function serializePortableDraft(input: PacketInput, letter: string) {
  const { title, company, description, locale } = input;
  return JSON.stringify(
    portableDraftSchema.parse({
      format: "rolefoundry-preparation-draft",
      version: 1,
      target: { title, company, description, locale },
      letter,
    }),
    null,
    2,
  );
}
export function parsePortableDraft(text: string): PortableDraft {
  try {
    if (new TextEncoder().encode(text).length > portableDraftMaxBytes) throw Error();
    return portableDraftSchema.parse(JSON.parse(text));
  } catch {
    throw Error("Invalid private draft file");
  }
}
