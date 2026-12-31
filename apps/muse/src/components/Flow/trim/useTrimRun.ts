import {
  ABORTED_ERROR,
  buildMediaRef,
  type NodeRunOutcome,
  useCanvasWriterStatus,
  useFlowStorage,
  useOptionalCanvasLease,
  useRegisterNodeRunner,
} from "@splayflo/flow";
import { useReactFlow } from "@xyflow/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { readTrimPlan } from "./readTrimPlan";
import { readTrimResult } from "./readTrimResult";
import { renderTrim } from "./renderTrim";

export function useTrimRun(id: string, previewKey: string | null) {
  const flow = useReactFlow();
  const { media } = useFlowStorage();
  const lease = useOptionalCanvasLease();
  const writer = useCanvasWriterStatus();
  const writerRef = useRef(writer);
  writerRef.current = writer;
  const mounted = useRef(true);
  const isOwner = useCallback(
    () =>
      mounted.current &&
      (lease ? lease.status.get() : writerRef.current) === "owner",
    [lease]
  );
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState<{ key: string; message: string }>();
  const active = useRef<{
    key: string;
    controller: AbortController;
    promise: Promise<NodeRunOutcome>;
  } | null>(null);

  const getPlan = useCallback(
    (data: Record<string, unknown>) =>
      readTrimPlan(
        data,
        flow.getEdges().filter((edge) => edge.target === id),
        flow.getNode
      ),
    [flow, id]
  );
  const stop = useCallback(() => {
    const previous = active.current;
    active.current = null;
    previous?.controller.abort();
    setRunning(false);
  }, []);

  const run = useCallback(async (): Promise<NodeRunOutcome> => {
    if (!isOwner()) {
      return { ok: false, error: "This tab is read-only." };
    }
    const node = flow.getNode(id);
    if (!node) {
      return { ok: false, error: ABORTED_ERROR };
    }
    const { source, range, key } = getPlan(node.data);
    if (!(key && source && range)) {
      return {
        ok: false,
        error: "Connect one playable audio or video source.",
      };
    }
    if (
      node.data.renderKey === key &&
      readTrimResult(node.data)?.kind === source.kind
    ) {
      return { ok: true };
    }
    if (active.current?.key === key) {
      return active.current.promise;
    }
    active.current?.controller.abort();
    const controller = new AbortController();
    const { signal } = controller;
    const isCurrent = (data: Record<string, unknown> | undefined) =>
      isOwner() &&
      !signal.aborted &&
      data !== undefined &&
      getPlan(data).key === key;
    setRunning(true);
    setFailure(undefined);

    const promise = Promise.resolve().then(
      async (): Promise<NodeRunOutcome> => {
        try {
          signal.throwIfAborted();
          const input = await media.get(source.assetId);
          if (!input) {
            throw new Error("The trim source could not be loaded.");
          }
          const file = await renderTrim(input, source.kind, range, signal);
          if (!isCurrent(flow.getNode(id)?.data)) {
            return { ok: false, error: ABORTED_ERROR };
          }
          const assetId = await media.put(file.blob, { deviceOnly: true });
          const ref = buildMediaRef({
            assetId,
            blob: file.blob,
            decoded: file,
            kind: source.kind,
            name:
              source.kind === "audio"
                ? "trimmed-audio.wav"
                : "trimmed-video.mp4",
          });
          if (!ref) {
            throw new Error(
              "The rendered clip has no usable size or duration."
            );
          }
          let committed = false;
          flushSync(() =>
            flow.setNodes((nodes) =>
              nodes.map((item) => {
                if (item.id !== id || !isCurrent(item.data)) {
                  return item;
                }
                committed = true;
                return {
                  ...item,
                  data: { ...item.data, media: ref, renderKey: key },
                };
              })
            )
          );
          return committed ? { ok: true } : { ok: false, error: ABORTED_ERROR };
        } catch (reason) {
          if (!isCurrent(flow.getNode(id)?.data)) {
            return { ok: false, error: ABORTED_ERROR };
          }
          const message =
            reason instanceof Error
              ? reason.message
              : "The clip could not be rendered.";
          setFailure({ key, message });
          return { ok: false, error: message };
        } finally {
          if (active.current?.controller === controller) {
            active.current = null;
            if (mounted.current) {
              setRunning(false);
            }
          }
        }
      }
    );
    active.current = { key, controller, promise };
    return promise;
  }, [flow, getPlan, id, isOwner, media]);

  useRegisterNodeRunner(id, run);
  useEffect(() => {
    const node = flow.getNode(id);
    if (
      active.current &&
      (!node ||
        active.current.key !== getPlan(node.data).key ||
        writer !== "owner")
    ) {
      stop();
    }
  }, [flow, getPlan, id, previewKey, stop, writer]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      active.current?.controller.abort();
      active.current = null;
    };
  }, []);

  return {
    running,
    run,
    stop,
    isOwner,
    writable: writer === "owner",
    error: failure?.key === previewKey ? failure.message : null,
  };
}
