import "server-only";

export async function textWithin(response: Response, maximum: number) {
  const reader = response.body?.getReader();
  if (!reader) throw Error("Empty employer response.");
  try {
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done)
        return new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, size));
      size += value.byteLength;
      if (size > maximum) throw Error("Employer response exceeded its size limit.");
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
