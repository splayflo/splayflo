import type { LoadedScene } from "@splayflo/uikit";
import * as React from "react";
import type { SceneCache } from "./createSceneCache";
import type { SceneLoadRequest } from "./types";

export type SceneLoadState =
  | { phase: "idle" }
  | { phase: "loading" }
  | { phase: "ready"; scene: LoadedScene }
  | { phase: "failed"; message: string };

/**
 * The card's view of the node's cache. A new key loads; names and numbers
 * follow the current wires without loading again, so a renamed card shows its
 * new name in messages at once. While a new key loads the last scene stays,
 * so a reorder or a wire moved to the other socket never blanks the picture
 * being edited.
 */
export function useSceneLoad(
  cache: SceneCache,
  request: SceneLoadRequest | null
): SceneLoadState {
  const [settled, setSettled] = React.useState<{
    key: string;
    result:
      | { phase: "ready"; scene: LoadedScene }
      | { phase: "failed"; message: string };
  } | null>(null);
  const latest = React.useRef(request);
  React.useLayoutEffect(() => {
    latest.current = request;
  });
  const key = request?.key ?? null;
  const loaded =
    settled?.result.phase === "ready" ? settled.result.scene : null;
  // The wires' names and numbers as a value: a render with the same ones keeps
  // the same scene object, so what is memoized on it (the frame, the drawing)
  // does not run again.
  const rowNames = JSON.stringify(
    request?.rows.map((row) => [row.key, row.name, row.index]) ?? []
  );
  const scene = React.useMemo(() => {
    if (loaded === null || request === null) {
      return null;
    }
    const names = new Map(request.rows.map((row) => [row.key, row]));
    return {
      ...loaded,
      rows: loaded.rows.map((row) => {
        const current = names.get(row.key);
        return current
          ? { ...row, name: current.name, index: current.index }
          : row;
      }),
    };
  }, [loaded, rowNames]);

  React.useEffect(() => {
    const current = latest.current;
    if (key === null || current === null) {
      // Nothing was shown in between, so the next key starts from nothing.
      setSettled(null);
      return;
    }
    let live = true;
    cache.load(current).then(
      (scene) => {
        if (live) {
          setSettled({ key, result: { phase: "ready", scene } });
        }
      },
      (error: unknown) => {
        if (live) {
          setSettled({
            key,
            result: {
              phase: "failed",
              message:
                error instanceof Error
                  ? error.message
                  : "The scene could not be loaded",
            },
          });
        }
      }
    );
    return () => {
      live = false;
    };
  }, [cache, key]);

  if (request === null) {
    return { phase: "idle" };
  }
  if (settled === null) {
    return { phase: "loading" };
  }
  if (settled.result.phase === "failed") {
    return settled.key === request.key ? settled.result : { phase: "loading" };
  }
  return scene === null ? { phase: "loading" } : { phase: "ready", scene };
}
