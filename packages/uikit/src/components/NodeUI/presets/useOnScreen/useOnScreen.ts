import { useEffect, useState } from "react";

/**
 * Whether an element is on screen in a visible tab. React Flow keeps every
 * card mounted, so a card off screen must not keep drawing. Without
 * IntersectionObserver (tests) an element counts as on screen.
 */
export function useOnScreen(element: Element | null): boolean {
  const [intersecting, setIntersecting] = useState(true);
  const [pageVisible, setPageVisible] = useState(
    () =>
      typeof document === "undefined" || document.visibilityState !== "hidden"
  );

  useEffect(() => {
    if (!element || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      const entry = entries.at(-1);
      if (entry) {
        setIntersecting(entry.isIntersecting);
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  useEffect(() => {
    const update = () => setPageVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  return intersecting && pageVisible;
}
