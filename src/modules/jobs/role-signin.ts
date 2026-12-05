import { z } from "zod";

/** Carry a public role identifier, never a caller-provided redirect URL. */
export function roleSignInHref(roleId: string) {
  const parsed = z.uuid().safeParse(roleId);
  return parsed.success ? `/account/?returnRole=${parsed.data.toLowerCase()}` : "/account/";
}

export function roleReturnHref(search: string): string | null {
  if (search.length > 4096) return null;
  const values = new URLSearchParams(search).getAll("returnRole");
  if (values.length !== 1) return null;
  const parsed = z.uuid().safeParse(values[0]);
  return parsed.success ? `/roles/${parsed.data.toLowerCase()}/` : null;
}
