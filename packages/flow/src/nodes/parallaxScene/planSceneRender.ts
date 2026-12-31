import {
  CAMERA_NEEDS_DEPTH,
  type DepthConvention,
  readLayerSettings,
  readObjectSettings,
  resolvePainting,
  type SceneMove,
} from "@splayflo/uikit";
import { sceneRenderKey } from "./sceneRenderKey";
import type {
  SceneDepthInput,
  SceneInput,
  SceneLayerInput,
  SceneObjectInput,
  ScenePlan,
} from "./types";

/**
 * What the scene can render now, or why not (spec, "Inputs", "Messages").
 * Without a Scene wire there is no scene, whatever Moving things holds. A
 * wire or depth map still waiting for its image waits, so a cascade runs the
 * node upstream first. A camera moved from home with no depth map wired is
 * ready, with Render held back: a blocked plan loads no scene, and the person
 * could not see or reset the camera.
 */
export function planSceneRender({
  layers,
  objects,
  depth,
  move,
  convention,
}: {
  layers: readonly SceneInput[];
  objects: readonly SceneInput[];
  depth: SceneDepthInput | null;
  move: SceneMove;
  convention: DepthConvention;
}): ScenePlan {
  if (layers.length === 0) {
    return { kind: "empty" };
  }
  const named = [
    ...layers.map((input) => ({
      input,
      name: `Scene ${input.index} (${input.label})`,
    })),
    ...objects.map((input) => ({
      input,
      name: `Moving thing ${input.index} (${input.label})`,
    })),
  ];
  for (const { input, name } of named) {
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
  if (depth?.skipped === "loop") {
    return {
      kind: "blocked",
      error: "The depth map would loop back into this node.",
    };
  }
  if (depth?.skipped === "datatype") {
    return { kind: "blocked", error: "The depth map is not an image." };
  }
  if (depth?.several) {
    return {
      kind: "blocked",
      error: `The depth map gives several images. Set the ${depth.label} to pick one.`,
    };
  }
  const waiting = named.find(({ input }) => input.image === null);
  if (waiting) {
    return { kind: "waiting", message: `Waiting for ${waiting.name}` };
  }
  if (depth && depth.image === null) {
    return { kind: "waiting", message: "Waiting for the depth map" };
  }
  const { painting, otherShape } = resolvePainting(
    layers.map((input) =>
      input.image
        ? { width: input.image.width, height: input.image.height }
        : null
    )
  );
  if (painting === null) {
    // Every Scene wire has an image by now, so a painting is always found:
    // this only narrows the type, and says so if that ever stops holding.
    return { kind: "blocked", error: "The scene has no painting." };
  }
  const sceneLayers = layers.map(
    (input, position): SceneLayerInput => ({
      ...input,
      settings: readLayerSettings(input.settings),
      otherShape: otherShape[position] ?? false,
    })
  );
  const sceneObjects = objects.map(
    (input): SceneObjectInput => ({
      ...input,
      settings: readObjectSettings(input.settings),
    })
  );
  const moved = [move.camera.start, move.camera.end].some(
    (key) => key.x !== 0 || key.y !== 0 || key.z !== 0
  );
  return {
    kind: "ready",
    renderKey: sceneRenderKey({
      layers: sceneLayers,
      objects: sceneObjects,
      depth: depth?.image ? { assetId: depth.image.assetId, convention } : null,
      move,
    }),
    painting,
    layers: sceneLayers,
    objects: sceneObjects,
    depth: depth?.image ?? null,
    renderBlock: moved && depth === null ? CAMERA_NEEDS_DEPTH : null,
  };
}
