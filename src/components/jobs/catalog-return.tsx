"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type Visit = { id: string; search: string };
const SearchOrigin = createContext<Visit | null>(null);
const SetOrigin = createContext<(value: Visit) => void>(() => {});

// A client-side visit can return to its public search without putting the search
// in the role URL, a shared link, a browser store, or the role request.
export function CatalogReturnProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [origin, setOrigin] = useState<Visit | null>(null);
  useEffect(() => {
    setOrigin((previous) =>
      previous && pathname.replace(/\/$/, "") === "/roles/" + previous.id ? previous : null,
    );
  }, [pathname]);
  return (
    <SetOrigin.Provider value={setOrigin}>
      <SearchOrigin.Provider value={origin}>{children}</SearchOrigin.Provider>
    </SetOrigin.Provider>
  );
}

export const openingAnchor = (id: string) => "opening-" + id;

export function useRememberSearch() {
  return useContext(SetOrigin);
}

export function useCatalogReturn(id: string) {
  const origin = useContext(SearchOrigin);
  return origin?.id === id ? origin.search + "#" + openingAnchor(id) : null;
}
