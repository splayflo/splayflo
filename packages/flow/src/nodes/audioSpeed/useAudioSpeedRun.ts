import {
  type AudioSpeedRenderInput,
  prepareAudioSpeedRender,
  renderAudioSpeed,
} from "@splayflo/uikit";
import { useReactFlow } from "@xyflow/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { toMediaRef } from "@/assets/toMediaRef";
import { useCanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import {
  type ObserveRenderWrites,
  useTransientCanvasRun,
} from "@/editor/useTransientCanvasRun";
import { buildMediaRef } from "@/nodes/llm/buildMediaRef";
import type { ResolveSourcePayload } from "@/nodes/parallaxScene/types";
import { useOptionalCanvasLease } from "@/storage/CanvasLeaseContext";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import { ABORTED_ERROR, type NodeRunOutcome } from "@/stores/flowNodeRunners";
import { useRegisterNodeRunner } from "@/utils/useRegisterNodeRunner/useRegisterNodeRunner";
import { audioSpeedPlan } from "./audioSpeedPlan";

export function useAudioSpeedRun(
  id: string,
  resolve: ResolveSourcePayload,
  previewKey: string | null
) {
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
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [failure, setFailure] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const active = useRef<{
    controller: AbortController;
    key: string;
    promise: Promise<NodeRunOutcome>;
  } | null>(null);

  const getPlan = useCallback(
    (data: Record<string, unknown>) =>
      audioSpeedPlan(
        data,
        flow.getEdges().filter((edge) => edge.target === id),
        flow.getNode,
        resolve
      ),
    [flow, id, resolve]
  );
  const stop = useCallback(() => {
    const job = active.current;
    active.current = null;
    job?.controller.abort();
    setProgress(null);
  }, []);
  const renderAudio = useCallback(
    async (
      observeWrites: ObserveRenderWrites,
      preview?: {
        key: string;
        input: AudioSpeedRenderInput;
      }
    ): Promise<NodeRunOutcome> => {
      if (!isOwner()) {
        return { ok: false, error: "This tab is read-only." };
      }
      const node = flow.getNode(id);
      if (!node) {
        return { ok: false, error: ABORTED_ERROR };
      }
      const { key, audio, video, settings, output } = getPlan(node.data);
      if (!(key && audio && video)) {
        return {
          ok: false,
          error: "Connect one playable soundtrack and one source video.",
        };
      }
      if (
        node.data.renderKey === key &&
        toMediaRef(node.data.media)?.kind === "video"
      ) {
        return { ok: true };
      }
      if (active.current?.key === key) {
        return active.current.promise;
      }
      active.current?.controller.abort();
      const controller = new AbortController();
      const { signal } = controller;
      const checkCurrent = (data: Record<string, unknown> | undefined) =>
        isOwner() &&
        !signal.aborted &&
        data !== undefined &&
        getPlan(data).key === key;
      setProgress({ done: 0, total: 1 });
      setFailure(null);

      const promise = Promise.resolve().then(
        async (): Promise<NodeRunOutcome> => {
          const urls: string[] = [];
          try {
            signal.throwIfAborted();
            let input = preview?.key === key ? preview.input : undefined;
            if (!input) {
              const [audioBlob, videoBlob] = await Promise.all([
                media.get(audio.assetId),
                media.get(video.assetId),
              ]);
              signal.throwIfAborted();
              if (!(audioBlob && videoBlob)) {
                throw new Error(
                  "The soundtrack or source video could not be loaded."
                );
              }
              const audioUrl = URL.createObjectURL(audioBlob);
              urls.push(audioUrl);
              const videoUrl = URL.createObjectURL(videoBlob);
              urls.push(videoUrl);
              input = await prepareAudioSpeedRender(
                audioUrl,
                videoUrl,
                settings,
                signal
              );
            }
            const file = await renderAudioSpeed(
              input,
              output,
              signal,
              (done, total) => {
                if (active.current?.controller === controller) {
                  setProgress({ done, total });
                }
              }
            );
            if (!checkCurrent(flow.getNode(id)?.data)) {
              return { ok: false, error: ABORTED_ERROR };
            }
            const assetId = await observeWrites(signal, () =>
              checkCurrent(flow.getNode(id)?.data)
            ).put(file.blob, { deviceOnly: true });
            const ref = buildMediaRef({
              assetId,
              blob: file.blob,
              kind: "video",
              decoded: file,
              name: file.name,
            });
            if (ref?.kind !== "video") {
              throw new Error("The video has no usable size or duration.");
            }
            let committed = false;
            flushSync(() =>
              flow.setNodes((nodes) =>
                nodes.map((item) => {
                  if (item.id !== id || !checkCurrent(item.data)) {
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
            return committed
              ? { ok: true }
              : { ok: false, error: ABORTED_ERROR };
          } catch (reason) {
            if (!checkCurrent(flow.getNode(id)?.data)) {
              return { ok: false, error: ABORTED_ERROR };
            }
            const message =
              reason instanceof Error
                ? reason.message
                : "The video could not be rendered.";
            setFailure({ key, message });
            return { ok: false, error: message };
          } finally {
            for (const url of urls) {
              URL.revokeObjectURL(url);
            }
            if (active.current?.controller === controller) {
              active.current = null;
              if (mounted.current) {
                setProgress(null);
              }
            }
          }
        }
      );
      active.current = { controller, key, promise };
      return promise;
    },
    [flow, getPlan, id, isOwner, media]
  );
  const run = useTransientCanvasRun(
    "Audio Speed rendering",
    media,
    renderAudio
  );

  const runDownstream = useCallback(() => run(), [run]);
  useRegisterNodeRunner(id, runDownstream);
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
    isOwner,
    writable: writer === "owner",
    run,
    stop,
    progress,
    error: failure?.key === previewKey ? failure.message : null,
  };
}
