import { useSyncExternalStore } from "react";
import {
  NODE_SHADOW_DARK,
  NODE_SHADOW_LIGHT,
  type NodeShadowTheme,
} from "../Node.constants";

const isDark = (): boolean =>
  typeof document !== "undefined" &&
  document.documentElement.getAttribute("data-theme") === "dark";

const subscribe = (onChange: () => void): (() => void) => {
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

/**
 * The active node-shadow endpoint pair, tracking `documentElement[data-theme]`.
 * Black shadows read stronger over light backgrounds, so light and dark carry
 * different opacities (see Node.constants). Re-renders on theme flips.
 */
export function useNodeShadowTheme(): NodeShadowTheme {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  return dark ? NODE_SHADOW_DARK : NODE_SHADOW_LIGHT;
}
