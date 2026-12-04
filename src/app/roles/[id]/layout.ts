import type { ReactNode } from "react";
/** Give this live segment its own unavailable-role boundary, including non-streaming bot requests. */
export default function RoleLayout({ children }: { children: ReactNode }) {
  return children;
}
