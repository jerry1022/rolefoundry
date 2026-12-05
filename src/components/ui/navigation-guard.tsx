"use client";
import NextLink from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ComponentProps,
  type ReactNode,
} from "react";

type Check = () => boolean;
const NavigationContext = createContext({
  register:
    (_check: Check): (() => void) =>
    () => {},
  confirm: (): boolean => true,
});

/** Navigation checks live only in this mounted shell, never in shared server state. */
export function NavigationGuardProvider({ children }: { children: ReactNode }) {
  const checks = useRef(new Map<symbol, Check>());
  const register = useCallback((check: Check) => {
    const key = Symbol();
    checks.current.set(key, check);
    return () => {
      checks.current.delete(key);
    };
  }, []);
  const confirm = useCallback(() => {
    for (const check of checks.current.values()) if (!check()) return false;
    return true;
  }, []);
  const value = useMemo(() => ({ register, confirm }), [register, confirm]);
  return <NavigationContext.Provider value={value}>{children}</NavigationContext.Provider>;
}

/** Read the current form/owner on navigation, not the state at registration time. */
export function useNavigationCheck(check: Check) {
  const { register } = useContext(NavigationContext);
  const latest = useRef(check);
  latest.current = check;
  useEffect(() => register(() => latest.current()), [register]);
}

/** Next calls onNavigate only for same-tab SPA navigation, excluding downloads/new tabs. */
export function GuardedLink({ onClick, onNavigate, ...props }: ComponentProps<typeof NextLink>) {
  const { confirm } = useContext(NavigationContext);
  const destination = useRef<string | null>(null);
  return (
    <NextLink
      {...props}
      onClick={(event) => {
        destination.current = event.currentTarget.href;
        onClick?.(event);
      }}
      onNavigate={(event) => {
        const current = new URL(window.location.href);
        const target = destination.current ? new URL(destination.current) : null;
        const sameDocument =
          target?.origin === current.origin &&
          target.pathname === current.pathname &&
          target.search === current.search;
        if (!sameDocument && !confirm()) {
          event.preventDefault();
          return;
        }
        onNavigate?.(event);
      }}
    />
  );
}
