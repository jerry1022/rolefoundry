import { IsolatedResumeProcessor } from "../../../src/modules/resume/adapters/isolated-process";
let ready = false;
/** Checks deployed parser/font assets without saving documents or using personal records. */
export async function documentRuntimeReady(root: string, signal: AbortSignal) {
  if (ready) return;
  const processor = new IsolatedResumeProcessor(undefined, root);
  const id = "00000000-0000-4000-8000-000000000001";
  const text = "RoleFoundry worker readiness check";
  const bytes = await processor.render(
    {
      facts: [{ id, text, kind: "other", state: "unspecified", skillIds: [], sourceBlockId: null }],
      sections: [{ id, heading: "Readiness", factIds: [id] }],
    },
    signal,
  );
  const parsed = await processor.parse(bytes, "application/pdf", signal);
  if (!parsed.text.includes(text)) throw new Error("RF_UNAVAILABLE");
  ready = true;
}
