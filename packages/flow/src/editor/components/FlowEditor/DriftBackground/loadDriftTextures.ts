import {
  type DriftFleck,
  type DriftPlaneSpec,
  type DriftSpec,
  driftDetailLightness,
  driftDetailPixels,
  driftFlecks,
  driftMistLightness,
  driftMistPixels,
} from "@splayflo/uikit";

export type DriftTextures = {
  /** The mist, `spec.mist.texels` square; drawn scaled up to `spec.mist.tile` px. */
  mist: HTMLCanvasElement;
  /** Grain, dust and fibres, `spec.detail.tile` square at one texel per px. */
  detail: HTMLCanvasElement;
  planes: readonly { plane: DriftPlaneSpec; flecks: readonly DriftFleck[] }[];
};

const loaded = new WeakMap<DriftSpec, Promise<DriftTextures | null>>();

/**
 * The mist and detail tiles for a scheme, built once per page and shared by
 * every canvas that shows it, so switching canvases or appearance back costs
 * nothing.
 *
 * Each tile is about 50 ms of work and gets a task of its own, started after
 * the current one, so neither lands inside the frame that mounts the editor.
 * Without a 2D context (a test DOM) this resolves to `null` before any work.
 */
export function loadDriftTextures(
  spec: DriftSpec
): Promise<DriftTextures | null> {
  const known = loaded.get(spec);
  if (known) {
    return known;
  }
  const building = buildDriftTextures(spec);
  loaded.set(spec, building);
  return building;
}

async function buildDriftTextures(
  spec: DriftSpec
): Promise<DriftTextures | null> {
  if (!document.createElement("canvas").getContext("2d")) {
    return null;
  }
  await nextTask();
  const mist = tileCanvas(
    spec.mist.texels,
    driftMistPixels(spec.mist, driftMistLightness(spec.mist))
  );
  await nextTask();
  const detail = tileCanvas(
    spec.detail.tile,
    driftDetailPixels(spec.detail, driftDetailLightness(spec.detail))
  );
  if (!(mist && detail)) {
    return null;
  }
  return {
    mist,
    detail,
    planes: spec.planes.map((plane) => ({ plane, flecks: driftFlecks(plane) })),
  };
}

function tileCanvas(
  size: number,
  pixels: Uint8ClampedArray<ArrayBuffer>
): HTMLCanvasElement | null {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) {
    return null;
  }
  context.putImageData(new ImageData(pixels, size, size), 0, 0);
  return canvas;
}

function nextTask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}
