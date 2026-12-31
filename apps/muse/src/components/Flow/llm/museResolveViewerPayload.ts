import type {
  FlowLlmCompletion,
  FlowRunResult,
  MediaRef,
  ResolveViewerPayloadFn,
} from "@splayflo/flow";
import {
  generativeOutDatatype,
  isChatPromptSourceHandle,
  loadCaptureAsset,
  readSelectedItems,
  readSequenceClips,
  SELECT_ITEM_PREFIX,
  SELECT_OUT,
  toMediaRef,
  VIDEO_CLIPS_OUT,
  viewerPayloadLease,
} from "@splayflo/flow";
import { TRIM_OUT } from "@splayflo/uikit";
import {
  AUDIO_SPEED_OUT,
  CAMERA_MOVE_TEXT_OUT_HANDLE,
  CAMERA_PATH_TEXT_OUT_HANDLE,
  CAPTURE_FRAME_OUT,
  CINEMATIC_STYLE_OUT_HANDLE,
  COALESCE_OUT_HANDLE,
  COMPOSE_CLEAN_OUT_HANDLE,
  COMPOSE_DIRECTIONS_OUT_HANDLE,
  COMPOSE_OUT_HANDLE,
  DEPTH_LIGHT_END_FRAME_HANDLE,
  DEPTH_LIGHT_OUT_HANDLE,
  DEPTH_LIGHT_START_FRAME_HANDLE,
  EDIT_VIDEO_OUT_HANDLE,
  IMAGE_TRANSITION_END_FRAME_HANDLE,
  IMAGE_TRANSITION_OUT_HANDLE,
  IMAGE_TRANSITION_START_FRAME_HANDLE,
  IMAGE_UPSCALE_OUT_HANDLE,
  LLM_OUT_HANDLE,
  MEDIA_AUDIO_OUT_HANDLE,
  MEDIA_IMAGE_OUT_HANDLE,
  MEDIA_VIDEO_OUT_HANDLE,
  MERGE_OUT_HANDLE,
  MERGE_VIDEO_OUT_HANDLE,
  MODEL_VIEW_OUT_HANDLE,
  OBJECT3D_VIEW_OUT_HANDLE,
  PARALLAX_SCENE_END_FRAME_HANDLE,
  PARALLAX_SCENE_OUT_HANDLE,
  PARALLAX_SCENE_START_FRAME_HANDLE,
  REDUCE_OUT_HANDLE,
  REPLACE_OUT_HANDLE,
  SEGMENT_IMAGE_CUTOUT,
  SEGMENT_IMAGE_MASK,
  TEXT_EDITOR_OUT_HANDLE,
  VIDEO_UPSCALE_OUT_HANDLE,
  VIEWER_OUT_HANDLE,
} from "../constants";
import { createMuseAssetUrls, type MuseAssetUrls } from "./createMuseAssetUrls";
import { museMediaRefToViewerValue } from "./museMediaRefToViewerValue";
import { museReadReduceOutput } from "./museReadReduceOutput";
import { museResolveSourcePayload } from "./museResolveSourcePayload";

type LoadAsset = (assetId: string) => Promise<Blob | undefined>;

export function createMuseResolveViewerPayload(
  loadAsset: LoadAsset,
  assetUrls: MuseAssetUrls = createMuseAssetUrls(),
  videoPosterFor?: (data: Record<string, unknown>) => string | undefined
): ResolveViewerPayloadFn {
  // An object URL avoids a large base64 copy. The lease lets the viewer
  // release it when the file is no longer visible.
  const leaseAsset = async (
    ref: MediaRef,
    posterId?: string,
    captureSignal?: AbortSignal
  ): Promise<unknown | undefined> => {
    const blob = captureSignal
      ? await loadCaptureAsset(loadAsset, ref.assetId, captureSignal)
      : await loadAsset(ref.assetId);
    if (!blob) {
      return undefined;
    }
    const posterBlob = posterId ? await loadAsset(posterId) : undefined;
    const url = assetUrls.acquire(ref.assetId, blob);
    const poster =
      posterId && posterBlob
        ? assetUrls.acquire(posterId, posterBlob)
        : undefined;
    return viewerPayloadLease(
      museMediaRefToViewerValue(ref, url.src, poster?.src),
      () => {
        url.release();
        poster?.release();
      },
      ref.kind === "image" ? ref.assetId : undefined
    );
  };

  return async (
    sourceNode: { id: string; data: Record<string, unknown> },
    sourceHandle: string | null | undefined,
    _runs: Record<string, FlowRunResult>,
    completions: Record<string, FlowLlmCompletion>,
    signal?: AbortSignal
  ): Promise<unknown | undefined> => {
    if (
      isChatPromptSourceHandle(sourceHandle) ||
      sourceHandle === CAMERA_PATH_TEXT_OUT_HANDLE ||
      sourceHandle === CAMERA_MOVE_TEXT_OUT_HANDLE ||
      sourceHandle === COMPOSE_DIRECTIONS_OUT_HANDLE
    ) {
      return museResolveSourcePayload(
        sourceNode,
        sourceHandle,
        _runs,
        completions
      );
    }
    const toViewerValue = async (
      value: unknown
    ): Promise<unknown | undefined> => {
      if (typeof value === "string") {
        return value === "" ? undefined : value;
      }
      const ref = toMediaRef(value);
      return ref
        ? leaseAsset(
            ref,
            undefined,
            sourceHandle === CAPTURE_FRAME_OUT ? signal : undefined
          )
        : undefined;
    };

    if (sourceHandle === SELECT_OUT || sourceHandle === VIDEO_CLIPS_OUT) {
      const items =
        sourceHandle === SELECT_OUT
          ? readSelectedItems(sourceNode.data)
          : readSequenceClips(sourceNode.data);
      return toViewerValue(items[0]?.payload);
    }
    if (
      sourceHandle === REDUCE_OUT_HANDLE ||
      sourceHandle === VIEWER_OUT_HANDLE
    ) {
      // Cursor mode renders a single payload, so a "many" reduce shows its
      // first item here, also passed on through a viewer; the whole selection
      // is what gallery mode is for.
      const { values } = museReadReduceOutput(sourceNode.data);
      return values.length === 0 ? undefined : await toViewerValue(values[0]);
    }
    if (sourceHandle === COALESCE_OUT_HANDLE) {
      return toViewerValue(sourceNode.data.value);
    }
    if (
      sourceHandle?.startsWith(SELECT_ITEM_PREFIX) ||
      sourceHandle === CAPTURE_FRAME_OUT ||
      sourceHandle === PARALLAX_SCENE_START_FRAME_HANDLE ||
      sourceHandle === PARALLAX_SCENE_END_FRAME_HANDLE ||
      sourceHandle === DEPTH_LIGHT_START_FRAME_HANDLE ||
      sourceHandle === DEPTH_LIGHT_END_FRAME_HANDLE ||
      sourceHandle === IMAGE_TRANSITION_START_FRAME_HANDLE ||
      sourceHandle === IMAGE_TRANSITION_END_FRAME_HANDLE ||
      sourceHandle === SEGMENT_IMAGE_MASK ||
      sourceHandle === SEGMENT_IMAGE_CUTOUT ||
      sourceHandle === COMPOSE_OUT_HANDLE ||
      sourceHandle === COMPOSE_CLEAN_OUT_HANDLE ||
      sourceHandle === MODEL_VIEW_OUT_HANDLE ||
      sourceHandle === OBJECT3D_VIEW_OUT_HANDLE ||
      sourceHandle === TRIM_OUT
    ) {
      return toViewerValue(
        museResolveSourcePayload(sourceNode, sourceHandle, _runs, completions)
      );
    }

    let expectedKind: MediaRef["kind"] | undefined;
    if (
      sourceHandle === MEDIA_IMAGE_OUT_HANDLE ||
      sourceHandle === IMAGE_UPSCALE_OUT_HANDLE ||
      sourceHandle === REPLACE_OUT_HANDLE
    ) {
      expectedKind = "image";
    } else if (sourceHandle === MEDIA_AUDIO_OUT_HANDLE) {
      expectedKind = "audio";
    } else if (
      sourceHandle === MEDIA_VIDEO_OUT_HANDLE ||
      sourceHandle === EDIT_VIDEO_OUT_HANDLE ||
      sourceHandle === MERGE_VIDEO_OUT_HANDLE ||
      sourceHandle === VIDEO_UPSCALE_OUT_HANDLE ||
      sourceHandle === PARALLAX_SCENE_OUT_HANDLE ||
      sourceHandle === DEPTH_LIGHT_OUT_HANDLE ||
      sourceHandle === IMAGE_TRANSITION_OUT_HANDLE ||
      sourceHandle === AUDIO_SPEED_OUT
    ) {
      expectedKind = "video";
    }
    if (sourceHandle === LLM_OUT_HANDLE) {
      const datatype = generativeOutDatatype(
        typeof sourceNode.data.kind === "string"
          ? sourceNode.data.kind
          : undefined
      );
      if (
        datatype === "image" ||
        datatype === "video" ||
        datatype === "audio"
      ) {
        expectedKind = datatype;
      }
    }

    if (expectedKind) {
      const ref = toMediaRef(
        museResolveSourcePayload(sourceNode, sourceHandle, _runs, completions)
      );
      if (!ref || ref.kind !== expectedKind) {
        return undefined;
      }
      return leaseAsset(
        ref,
        ref.kind === "video" ? videoPosterFor?.(sourceNode.data) : undefined
      );
    }

    // Merge publishes its joined text to node data without a run, same as a
    // committed text editor — so both read straight off `data.value`.
    if (
      sourceHandle === TEXT_EDITOR_OUT_HANDLE ||
      sourceHandle === MERGE_OUT_HANDLE ||
      sourceHandle === CINEMATIC_STYLE_OUT_HANDLE
    ) {
      return sourceNode.data.value === "" ? undefined : sourceNode.data.value;
    }
    if (sourceHandle === LLM_OUT_HANDLE) {
      const completion = completions[sourceNode.id];
      return completion && !completion.isStreaming
        ? completion.text
        : undefined;
    }
    return undefined;
  };
}
