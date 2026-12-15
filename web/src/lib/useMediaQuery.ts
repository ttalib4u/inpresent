import { useSyncExternalStore } from "react";

/** true while the CSS media query matches, e.g. useMediaQuery("(min-width: 961px)") */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => true
  );
}