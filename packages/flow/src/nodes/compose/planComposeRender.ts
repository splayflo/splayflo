import type { CompositionScene } from "@splayflo/uikit";
import { composeRenderKey } from "./composeRenderKey";
import { COMPOSE_UNREADABLE_TEXT } from "./constants";
import type { ComposeInput, ComposePlan } from "./types";

/**
 * What Compose can render now, or why not (spec, "Rendering and freshness").
 * `scene` is null when the stored scene does not read. A shown layer whose
 * image is still coming waits, so a cascade runs its source first; a hidden
 * one never holds the render up.
 */
export function planComposeRender({
  scene,
  inputs,
}: {
  scene: CompositionScene | null;
  inputs: readonly ComposeInput[];
}): ComposePlan {
  if (scene === null) {
    return { kind: "blocked", error: COMPOSE_UNREADABLE_TEXT };
  }
  if (inputs.length === 0 && scene.marks.length === 0) {
    return { kind: "empty" };
  }
  for (const input of inputs) {
    const name = `Input ${input.index} (${input.label})`;
    if (input.skipped === "loop") {
      return {
        kind: "blocked",
        error: `${name} would loop back into this node.`,
      };
    }
    if (input.skipped === "datatype") {
      return { kind: "blocked", error: `${name} is not an image.` };
    }
    if (input.several) {
      return {
        kind: "blocked",
        error: `${name} gives several images. Set the ${input.label} to pick one.`,
      };
    }
  }
  const hidden = new Set(
    scene.layers.filter((layer) => layer.hidden).map((layer) => layer.id)
  );
  const waiting = inputs.find(
    (input) => input.image === null && !hidden.has(input.edgeId)
  );
  if (waiting) {
    return {
      kind: "waiting",
      message: `Waiting for input ${waiting.index} (${waiting.label})`,
    };
  }
  return {
    kind: "ready",
    renderKey: composeRenderKey(scene, inputs),
    scene,
    inputs,
  };
}
