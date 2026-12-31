import {
  type LoadedScene,
  loadScene,
  type ReadPixels,
  type SceneBitmap,
} from "@splayflo/uikit";
import type { SceneLoadRequest } from "./types";

export type SceneCacheDeps = {
  /** Decodes an image file; the app's is `createImageBitmap`. */
  decodeImage: (blob: Blob) => Promise<SceneBitmap>;
  /** Reads an image's pixels; the app's draws it on an OffscreenCanvas. */
  readPixels: ReadPixels;
};

export type SceneCache = {
  /** The decoded scene for a request; one load per key, started by whoever asks first. */
  load(request: SceneLoadRequest): Promise<LoadedScene>;
};

/**
 * One node's decoded images. The card, full screen, Render and the runner all
 * load through it, so a scene is decoded once, and the runner can start a
 * load itself: a cascade runs before React re-renders, and an off-screen card
 * never asks. Only the latest key is kept; a failed load is tried again.
 * Each image is decoded once and kept by asset id, so a reorder, a wire moved
 * to the other socket or new depth colors only analyze again. Images the
 * newest scene no longer uses leave the cache once that scene is ready, and
 * are never closed: a render, a GIF or the card can still be drawing an older
 * scene, and the garbage collector frees them when nothing does.
 */
export function createSceneCache(
  getBlob: (assetId: string) => Promise<Blob | undefined>,
  deps: Partial<SceneCacheDeps> = {}
): SceneCache {
  const decodeImage =
    deps.decodeImage ?? ((blob: Blob) => createImageBitmap(blob));
  let entry: { key: string; promise: Promise<LoadedScene> } | null = null;
  const bitmaps = new Map<string, Promise<SceneBitmap>>();

  const bitmapOf = (assetId: string): Promise<SceneBitmap> => {
    const held = bitmaps.get(assetId);
    if (held) {
      return held;
    }
    const promise = (async () => {
      const blob = await getBlob(assetId);
      if (!blob) {
        throw new Error(`Asset ${assetId} is not stored`);
      }
      return decodeImage(blob);
    })();
    bitmaps.set(assetId, promise);
    promise.catch(() => {
      if (bitmaps.get(assetId) === promise) {
        bitmaps.delete(assetId);
      }
    });
    return promise;
  };

  const decode = async (
    assetId: string,
    failure: string
  ): Promise<SceneBitmap> => {
    try {
      return await bitmapOf(assetId);
    } catch {
      throw new Error(failure);
    }
  };

  /** Keeps only the images `request` uses. */
  const prune = (request: SceneLoadRequest) => {
    const used = new Set(request.rows.map((row) => row.assetId));
    if (request.depth) {
      used.add(request.depth.assetId);
    }
    for (const assetId of bitmaps.keys()) {
      if (!used.has(assetId)) {
        bitmaps.delete(assetId);
      }
    }
  };

  const loadNow = async (request: SceneLoadRequest): Promise<LoadedScene> => {
    const images = await Promise.all(
      request.rows.map((row) =>
        decode(
          row.assetId,
          `${row.kind === "layer" ? "Scene" : "Moving thing"} ${row.index} (${row.name}) could not be loaded. Unplug it or wire another.`
        )
      )
    );
    let depth: SceneBitmap | null = null;
    if (request.depth) {
      try {
        depth = await decode(
          request.depth.assetId,
          "The depth map could not be loaded"
        );
      } catch {
        depth = null;
      }
    }
    const scene = loadScene(
      {
        painting: request.painting,
        rows: request.rows.flatMap((row, position) => {
          const image = images[position];
          return image
            ? [
                {
                  key: row.key,
                  index: row.index,
                  name: row.name,
                  kind: row.kind,
                  otherShape: row.otherShape,
                  image,
                },
              ]
            : [];
        }),
        depth,
        convention: request.depth?.convention ?? "marigold-spectral",
      },
      deps.readPixels
    );
    return request.depth && depth === null
      ? { ...scene, depthIssue: "unreadable" }
      : scene;
  };

  return {
    load(request) {
      if (entry?.key === request.key) {
        return entry.promise;
      }
      const promise = loadNow(request).then((scene) => {
        if (entry?.promise === promise) {
          prune(request);
        }
        return scene;
      });
      entry = { key: request.key, promise };
      promise.catch(() => {
        if (entry?.promise === promise) {
          entry = null;
        }
      });
      return promise;
    },
  };
}
