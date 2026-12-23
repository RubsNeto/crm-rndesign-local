import { useCallback, useSyncExternalStore } from "react";

export function useMediaQuery(query: string, serverMatch = false) {
  const subscribe = useCallback((onChange: () => void) => {
    const mediaQuery = window.matchMedia(query);
    mediaQuery.addEventListener("change", onChange);
    return () => mediaQuery.removeEventListener("change", onChange);
  }, [query]);
  const snapshot = useCallback(() => typeof window === "undefined" ? serverMatch : window.matchMedia(query).matches, [query, serverMatch]);
  return useSyncExternalStore(subscribe, snapshot, () => serverMatch);
}
