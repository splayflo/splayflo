import { persistentAtom } from "@nanostores/persistent";
import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark" | "system";

export const themeStore = persistentAtom<Theme>("theme", "system");

function applyTheme(theme: Theme) {
  if (typeof document === "undefined") {
    return;
  }

  let resolved: "light" | "dark";
  if (theme === "system") {
    resolved = window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  } else {
    resolved = theme;
  }

  document.documentElement.setAttribute("data-theme", resolved);
  document.documentElement.classList.toggle("dark", resolved === "dark");
}

// Initial sync and listen for changes
if (typeof window !== "undefined") {
  applyTheme(themeStore.get());

  themeStore.listen((theme) => {
    applyTheme(theme);
  });

  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", () => {
      if (themeStore.get() === "system") {
        applyTheme("system");
      }
    });
}

export function toggleTheme() {
  const current = themeStore.get();
  let resolved: "light" | "dark";

  if (current === "system") {
    resolved = window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  } else {
    resolved = current;
  }

  const next = resolved === "dark" ? "light" : "dark";
  themeStore.set(next);
}

const subscribeDataTheme = (onChange: () => void): (() => void) => {
  if (typeof document === "undefined") {
    return () => {
      // no DOM to observe (SSR / test without document)
    };
  }
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  return () => observer.disconnect();
};

const getResolvedSnapshot = (): "light" | "dark" =>
  typeof document !== "undefined" &&
  document.documentElement.getAttribute("data-theme") === "dark"
    ? "dark"
    : "light";

/**
 * The resolved app theme ("system" already folded in — applyTheme keeps
 * documentElement[data-theme] current). Canvas themes derive their mode from
 * this; it re-renders on every flip.
 */
export function useResolvedAppTheme(): "light" | "dark" {
  return useSyncExternalStore(
    subscribeDataTheme,
    getResolvedSnapshot,
    () => "dark"
  );
}
