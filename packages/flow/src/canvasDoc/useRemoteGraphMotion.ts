import {
  MOTION_EASE,
  MOTION_MS,
  MOTION_SCALE,
  useMotionReduced,
} from "@splayflo/uikit";
import { useStoreApi } from "@xyflow/react";
import { useCallback, useLayoutEffect, useRef } from "react";
import type { ElementKind, RemotePresence } from "./types";

type PendingExit = {
  original: Element;
  ghost: Element;
  parent: Element;
  opacity: string;
};

/** Plays live sync presence changes on the rendered graph without delaying the document patch. */
export function useRemoteGraphMotion(ready: boolean) {
  const store = useStoreApi();
  const reduced = useMotionReduced();
  const mark = useRef<
    ((kind: ElementKind, presence: RemotePresence) => void) | null
  >(null);

  useLayoutEffect(() => {
    if (reduced || !ready) {
      return;
    }
    const entering = new Map<string, { id: string; kind: ElementKind }>();
    const leaving = new Map<string, PendingExit>();
    const playing = new Map<string, () => void>();
    let observer: MutationObserver | undefined;

    const find = (root: HTMLElement, kind: ElementKind, id: string) =>
      root.querySelector(`.react-flow__${kind}[data-id="${CSS.escape(id)}"]`);
    const start = (key: string, element: Element, exitOpacity?: string) => {
      const origin = { transformBox: "fill-box", transformOrigin: "center" };
      const leaving = exitOpacity !== undefined;
      const animation = element.animate(
        leaving
          ? [{ opacity: exitOpacity }, { opacity: 0 }]
          : [
              { ...origin, opacity: 0, scale: MOTION_SCALE.nodeEnter },
              { ...origin, opacity: 1, scale: 1 },
            ],
        {
          duration: leaving ? MOTION_MS.nodeExit : MOTION_MS.nodeEnter,
          easing: `cubic-bezier(${(leaving ? MOTION_EASE.exit : MOTION_EASE.enter).join(",")})`,
        }
      );
      const stop = () => {
        animation.cancel();
        if (leaving) {
          element.remove();
        }
        if (playing.get(key) === stop) {
          playing.delete(key);
        }
      };
      playing.get(key)?.();
      playing.set(key, stop);
      animation.finished.then(stop, stop);
    };

    const flush = (root: HTMLElement) => {
      for (const [key, { kind, id }] of entering) {
        const element = find(root, kind, id);
        if (
          element !== null &&
          (!(element instanceof HTMLElement) ||
            element.style.visibility !== "hidden")
        ) {
          entering.delete(key);
          start(key, element);
        }
      }
      for (const [key, { original, ghost, parent, opacity }] of leaving) {
        if (!root.contains(original)) {
          leaving.delete(key);
          if (root.contains(parent)) {
            parent.append(ghost);
            start(key, ghost, opacity);
          }
        }
      }
      if (entering.size === 0 && leaving.size === 0) {
        observer?.disconnect();
        observer = undefined;
      }
    };

    mark.current = (kind, { added, removed }) => {
      const { domNode, panZoom } = store.getState();
      if (
        domNode === null ||
        panZoom === null ||
        typeof Element.prototype.animate !== "function" ||
        (added.length === 0 && removed.length === 0)
      ) {
        return;
      }
      for (const id of removed) {
        const key = `${kind}:${id}`;
        entering.delete(key);
        const element = find(domNode, kind, id);
        const visual = kind === "edge" ? element?.parentElement : element;
        const parent = visual?.parentElement;
        if (
          !(element && visual && parent) ||
          (visual instanceof HTMLElement &&
            visual.style.visibility === "hidden")
        ) {
          continue;
        }
        const clone = visual.cloneNode(true);
        if (!(clone instanceof Element)) {
          continue;
        }
        // The retiring copy contains only presentation. Mounting a second
        // React node or active media would restart its editor and jobs.
        for (const active of clone.querySelectorAll(
          "audio, video, iframe, canvas, object, embed, script"
        )) {
          active.remove();
        }
        for (const child of [
          clone,
          ...clone.querySelectorAll(
            "[data-id], [data-testid], [tabindex], [autofocus]"
          ),
        ]) {
          for (const attribute of [
            "data-id",
            "data-testid",
            "tabindex",
            "autofocus",
          ]) {
            child.removeAttribute(attribute);
          }
        }
        clone.setAttribute("aria-hidden", "true");
        clone.setAttribute("inert", "");
        clone.classList.add(
          "pointer-events-none!",
          "[&_*]:pointer-events-none!"
        );
        leaving.set(key, {
          original: visual,
          ghost: clone,
          parent,
          opacity: window.getComputedStyle(element).opacity || "1",
        });
      }
      for (const id of added) {
        const key = `${kind}:${id}`;
        leaving.delete(key);
        playing.get(key)?.();
        entering.set(key, { id, kind });
      }
      if (observer === undefined) {
        observer = new MutationObserver(() => flush(domNode));
        observer.observe(domNode, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ["style"],
        });
      }
    };
    return () => {
      mark.current = null;
      observer?.disconnect();
      for (const stop of playing.values()) {
        stop();
      }
    };
  }, [ready, reduced, store]);

  return useCallback((kind: ElementKind, presence: RemotePresence) => {
    mark.current?.(kind, presence);
  }, []);
}
