import type {
  ModelLook,
  ModelNote,
  ModelRect,
  ModelView,
} from "@splayflo/uikit";
import * as React from "react";
import { flushSync } from "react-dom";
import { useFlowWorkBlocked } from "@/editor/FlowPersistenceContext";
import {
  type ObserveRenderWrites,
  useTransientCanvasRun,
} from "@/editor/useTransientCanvasRun";
import type { FlowStorage } from "@/storage/types";
import { MODEL_VIEW_MESSAGES } from "./constants";
import { type DrawModelViewOutcome, drawModelView } from "./drawModelView";
import { modelViewKey } from "./modelViewKey";
import type { DrawOutcome, ImageRef, ModelRef } from "./types";

type Target = { model: ModelRef; view: ModelView; look: ModelLook };
type Inflight = {
  key: string;
  controller: AbortController;
  promise: Promise<DrawOutcome>;
};

export type UseModelViewArgs = {
  media: Pick<FlowStorage["media"], "get" | "put">;
  /** What the node holds now, as this render sees it. */
  model: ModelRef | null;
  view: ModelView;
  look: ModelLook;
  viewRender: ImageRef | null;
  viewRenderKey: string | null;
  /** Only the owner tab draws: a reader writes nothing. */
  owner: boolean;
  /** While the live view is out the stage draws nothing. */
  liveViewOut: boolean;
  /** What the node holds right now, read from the canvas, for the runner. */
  readNow: () =>
    | (Target & { viewRender: ImageRef | null; viewRenderKey: string | null })
    | null;
  /** Writes the picture, its key, what its file needs said and where it was cut, outside undo. */
  write: (
    render: ImageRef,
    key: string,
    notes: readonly ModelNote[],
    crop: ModelRect
  ) => void;
  render: Parameters<typeof drawModelView>[0]["render"];
  decode: Parameters<typeof drawModelView>[0]["decode"];
};

export type ModelViewDrawing = {
  /** The current View's key; null while there is no model. */
  key: string | null;
  /** This device holds a picture of the current angle. */
  current: boolean;
  rendering: boolean;
  /** The last draw's failure, for the key it was drawn for. */
  failure: { key: string; error: string } | null;
  /** The runner's draw: the picture, or the words it could not be. */
  draw: (override?: Target) => Promise<DrawOutcome>;
  drawAgain: () => void;
};

/**
 * The View draws itself (spec, "The View"): from an effect in the owner tab,
 * when the picture's key is not the current one, never while the live view is
 * out. A failed key is not tried again until the key changes or Draw again is
 * pressed, and a later visit by the runner answers the stored failure.
 */
export function useModelView({
  media,
  model,
  view,
  look,
  viewRender,
  viewRenderKey,
  owner,
  liveViewOut,
  readNow,
  write,
  render,
  decode,
}: UseModelViewArgs): ModelViewDrawing {
  const [rendering, setRendering] = React.useState(false);
  const [failure, setFailureState] = React.useState<{
    key: string;
    error: string;
  } | null>(null);
  const failureRef = React.useRef(failure);
  const setFailure = React.useCallback(
    (next: { key: string; error: string } | null) => {
      failureRef.current = next;
      setFailureState(next);
    },
    []
  );
  const inflight = React.useRef<Inflight | null>(null);
  const writeRef = React.useRef(write);
  writeRef.current = write;

  const key = model === null ? null : modelViewKey(model.assetId, view, look);
  const current = key !== null && viewRender !== null && viewRenderKey === key;

  const drawView = React.useCallback(
    (
      observeWrites: ObserveRenderWrites<UseModelViewArgs["media"]>,
      target: Target,
      targetKey: string
    ): Promise<DrawOutcome> => {
      const live = inflight.current;
      if (
        live !== null &&
        live.key === targetKey &&
        !live.controller.signal.aborted
      ) {
        return live.promise;
      }
      live?.controller.abort();
      const controller = new AbortController();
      setRendering(true);
      const promise = drawModelView({
        model: target.model,
        view: target.view,
        look: target.look,
        media: observeWrites(controller.signal),
        render,
        decode,
        signal: controller.signal,
      }).then((outcome: DrawModelViewOutcome): DrawOutcome => {
        if (inflight.current?.controller === controller) {
          inflight.current = null;
          setRendering(false);
        }
        if (outcome.kind === "aborted") {
          return { ok: false, error: "A newer view replaced this one" };
        }
        if (outcome.kind === "failed") {
          setFailure({ key: targetKey, error: outcome.error });
          return {
            ok: false,
            error: `${MODEL_VIEW_MESSAGES.viewFailedPrefix}${outcome.error}`,
          };
        }
        setFailure(null);
        // A system write, outside any history step. Flushed: a cascade calls
        // the next runner as soon as this one resolves, and that runner reads
        // the canvas before React would apply a queued write.
        flushSync(() =>
          writeRef.current(outcome.ref, targetKey, outcome.notes, outcome.crop)
        );
        return { ok: true };
      });
      inflight.current = { key: targetKey, controller, promise };
      return promise;
    },
    [decode, render, setFailure]
  );

  const start = useTransientCanvasRun("Model View rendering", media, drawView);
  const workBlocked = useFlowWorkBlocked();

  React.useEffect(() => () => inflight.current?.controller.abort(), []);

  // The runner draws what the canvas holds now, never a stale closure.
  // An override is a model the node is about to hold: a version that has just
  // landed and is not projected into the node's data yet.
  const draw = React.useCallback(
    async (override?: Target): Promise<DrawOutcome> => {
      const now = readNow();
      const target = override ?? now;
      if (target === null) {
        return { ok: false, error: MODEL_VIEW_MESSAGES.runToMake };
      }
      const nowKey = modelViewKey(
        target.model.assetId,
        target.view,
        target.look
      );
      if (
        now !== null &&
        now.viewRender !== null &&
        now.viewRenderKey === nowKey
      ) {
        return { ok: true };
      }
      if (failureRef.current?.key === nowKey) {
        return {
          ok: false,
          error: `${MODEL_VIEW_MESSAGES.viewFailedPrefix}${failureRef.current.error}`,
        };
      }
      return await start(
        { model: target.model, view: target.view, look: target.look },
        nowKey
      );
    },
    [readNow, start]
  );

  const drawAgain = React.useCallback(() => {
    const now = readNow();
    if (!owner || now === null) {
      return;
    }
    setFailure(null);
    start(
      { model: now.model, view: now.view, look: now.look },
      modelViewKey(now.model.assetId, now.view, now.look)
    ).catch(() => undefined);
  }, [owner, readNow, setFailure, start]);

  React.useEffect(() => {
    if (
      !owner ||
      workBlocked ||
      liveViewOut ||
      model === null ||
      key === null ||
      current
    ) {
      return;
    }
    if (failureRef.current?.key === key || inflight.current?.key === key) {
      return;
    }
    start({ model, view, look }, key).catch(() => undefined);
  });

  return { key, current, rendering, failure, draw, drawAgain };
}
