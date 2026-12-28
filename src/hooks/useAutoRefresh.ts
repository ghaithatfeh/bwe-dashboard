import { useEffect, useRef } from "react";

/**
 * Calls `refresh` every `intervalMs` while the tab is visible, and right away
 * when the user comes back to it.
 */
export const useAutoRefresh = (refresh: () => void, intervalMs: number) => {
  // Always the latest callback, without restarting the timer on every render.
  const latest = useRef(refresh);
  useEffect(() => {
    latest.current = refresh;
  });

  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") latest.current();
    };
    const timer = setInterval(refreshIfVisible, intervalMs);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [intervalMs]);
};
