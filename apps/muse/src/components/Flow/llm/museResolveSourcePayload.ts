import type { FlowLlmCompletion, FlowRunResult } from "@splayflo/flow";
import {
  CHAT_SEQUENCE_OUT,
  cameraPathDirections,
  composeDirections,
  generativeOutDatatype,
  isRecord,
  PAIR_OUT,
  readCameraPath,
  readChatPromptOutput,
  readChatPromptSequence,
  readSelectedItem,
  readSelectedItems,
  readSequenceClips,
  readSequencePairs,
  SELECT_ITEM_PREFIX,
  SELECT_OUT,
  toMediaRef,
  VIDEO_CLIPS_OUT,
} from "@splayflo/flow";
import {
  cameraMoveDirections,
  readCameraMoves,
  TRIM_OUT,
} from "@splayflo/uikit";
import { readTrimResult } from "@/components/Flow/trim/readTrimResult";
import {
  AUDIO_SPEED_OUT,
  CAMERA_MOVE_TEXT_OUT_HANDLE,
  CAMERA_PATH_OUT_HANDLE,
  CAMERA_PATH_TEXT_OUT_HANDLE,
  CAPTURE_FRAME_KIND,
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
  MODEL_VIEW_MODEL_OUT_HANDLE,
  MODEL_VIEW_OUT_HANDLE,
  MODEL3D_OUT_HANDLE,
  OBJECT3D_MODEL_OUT_HANDLE,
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
import { readModelView } from "./readModelView";

export function museResolveSourcePayload(
  sourceNode: { id: string; data: Record<string, unknown> },
  sourceHandle: string | null | undefined,
  _runs: Record<string, FlowRunResult>,
  completions: Record<string, FlowLlmCompletion>
): unknown {
  if (sourceHandle === CHAT_SEQUENCE_OUT) {
    return readChatPromptSequence(sourceNode.data);
  }
  if (sourceHandle === SELECT_OUT) {
    return readSelectedItems(sourceNode.data).map((item) => item.payload);
  }
  if (sourceHandle?.startsWith(SELECT_ITEM_PREFIX)) {
    return readSelectedItem(sourceNode.data, sourceHandle)?.payload;
  }
  if (sourceHandle === PAIR_OUT) {
    return readSequencePairs(sourceNode.data);
  }
  if (sourceHandle === VIDEO_CLIPS_OUT) {
    return readSequenceClips(sourceNode.data).map((item) => item.payload);
  }
  const prompt = readChatPromptOutput(sourceNode.data, sourceHandle);
  if (prompt) {
    return prompt.body;
  }
  if (sourceHandle === CAPTURE_FRAME_OUT) {
    const ref = toMediaRef(sourceNode.data.media);
    return sourceNode.data.kind === CAPTURE_FRAME_KIND && ref?.kind === "image"
      ? ref
      : undefined;
  }
  if (
    sourceHandle === MEDIA_IMAGE_OUT_HANDLE ||
    sourceHandle === IMAGE_UPSCALE_OUT_HANDLE ||
    sourceHandle === REPLACE_OUT_HANDLE
  ) {
    const ref = toMediaRef(sourceNode.data.media ?? sourceNode.data.image);
    return ref?.kind === "image" ? ref : undefined;
  }
  if (
    sourceHandle === SEGMENT_IMAGE_MASK ||
    sourceHandle === SEGMENT_IMAGE_CUTOUT
  ) {
    const ref = toMediaRef(
      sourceHandle === SEGMENT_IMAGE_MASK
        ? sourceNode.data.media
        : sourceNode.data.segmentCutout
    );
    return sourceNode.data.kind === "segmentImage" && ref?.kind === "image"
      ? ref
      : undefined;
  }
  if (sourceHandle === MEDIA_AUDIO_OUT_HANDLE) {
    const ref = toMediaRef(sourceNode.data.media ?? sourceNode.data.image);
    return ref?.kind === "audio" ? ref : undefined;
  }
  if (sourceHandle === MEDIA_VIDEO_OUT_HANDLE) {
    const ref = toMediaRef(sourceNode.data.media ?? sourceNode.data.image);
    return ref?.kind === "video" ? ref : undefined;
  }
  if (sourceHandle === TRIM_OUT) {
    return readTrimResult(sourceNode.data);
  }
  if (sourceHandle === REDUCE_OUT_HANDLE) {
    // Reduce materialized its pick into its own data; hand it back verbatim so
    // a "many" selector still travels as the array the runner stored.
    const value = sourceNode.data.value;
    return value === null ? undefined : value;
  }
  if (
    sourceHandle === COALESCE_OUT_HANDLE ||
    sourceHandle === VIEWER_OUT_HANDLE
  ) {
    const value = sourceNode.data.value;
    return value === null ? undefined : value;
  }
  if (sourceHandle === TEXT_EDITOR_OUT_HANDLE) {
    const value = sourceNode.data.value;
    return typeof value === "string" && value !== "" ? value : undefined;
  }
  if (sourceHandle === CAMERA_PATH_OUT_HANDLE) {
    // The path is the node's own data; there is nothing to materialize.
    return readCameraPath(sourceNode.data);
  }
  if (sourceHandle === CAMERA_PATH_TEXT_OUT_HANDLE) {
    const path = readCameraPath(sourceNode.data);
    return path === undefined ? undefined : cameraPathDirections(path);
  }
  if (sourceHandle === CAMERA_MOVE_TEXT_OUT_HANDLE) {
    // The moves are the node's own data; the words are derived on demand.
    const stored = readCameraMoves(sourceNode.data);
    return stored === undefined
      ? undefined
      : cameraMoveDirections(stored.camera, stored.length);
  }
  if (
    sourceHandle === MERGE_OUT_HANDLE ||
    sourceHandle === CINEMATIC_STYLE_OUT_HANDLE
  ) {
    const value = sourceNode.data.value;
    return typeof value === "string" && value !== "" ? value : undefined;
  }
  if (
    sourceHandle === EDIT_VIDEO_OUT_HANDLE ||
    sourceHandle === MERGE_VIDEO_OUT_HANDLE ||
    sourceHandle === PARALLAX_SCENE_OUT_HANDLE ||
    sourceHandle === DEPTH_LIGHT_OUT_HANDLE ||
    sourceHandle === IMAGE_TRANSITION_OUT_HANDLE ||
    sourceHandle === AUDIO_SPEED_OUT
  ) {
    const ref = toMediaRef(sourceNode.data.media);
    return ref?.kind === "video" ? ref : undefined;
  }
  if (sourceHandle === MODEL3D_OUT_HANDLE) {
    const ref = toMediaRef(sourceNode.data.media);
    return ref?.kind === "model" ? ref : undefined;
  }
  if (
    sourceHandle === MODEL_VIEW_MODEL_OUT_HANDLE ||
    sourceHandle === OBJECT3D_MODEL_OUT_HANDLE
  ) {
    // Model View's model as this device last read it from its source; a 3D
    // Object's own file. Both in `model`.
    const ref = toMediaRef(sourceNode.data.model);
    return ref?.kind === "model" ? ref : undefined;
  }
  if (
    sourceHandle === MODEL_VIEW_OUT_HANDLE ||
    sourceHandle === OBJECT3D_VIEW_OUT_HANDLE
  ) {
    return readModelView(sourceNode.data);
  }
  if (sourceHandle === VIDEO_UPSCALE_OUT_HANDLE) {
    const ref = toMediaRef(sourceNode.data.media);
    return ref?.kind === "video" ? ref : undefined;
  }
  if (
    sourceHandle === PARALLAX_SCENE_START_FRAME_HANDLE ||
    sourceHandle === PARALLAX_SCENE_END_FRAME_HANDLE ||
    sourceHandle === DEPTH_LIGHT_START_FRAME_HANDLE ||
    sourceHandle === DEPTH_LIGHT_END_FRAME_HANDLE ||
    sourceHandle === IMAGE_TRANSITION_START_FRAME_HANDLE ||
    sourceHandle === IMAGE_TRANSITION_END_FRAME_HANDLE
  ) {
    // Rendered with the video, on this device only, as two image refs.
    const frames = sourceNode.data.frames;
    if (!isRecord(frames)) {
      return undefined;
    }
    const ref = toMediaRef(
      sourceHandle === PARALLAX_SCENE_START_FRAME_HANDLE ||
        sourceHandle === DEPTH_LIGHT_START_FRAME_HANDLE ||
        sourceHandle === IMAGE_TRANSITION_START_FRAME_HANDLE
        ? frames.start
        : frames.end
    );
    return ref?.kind === "image" ? ref : undefined;
  }
  if (
    sourceHandle === COMPOSE_OUT_HANDLE ||
    sourceHandle === COMPOSE_CLEAN_OUT_HANDLE
  ) {
    // Rendered on Render or a downstream request, on this device only.
    const render = sourceNode.data.render;
    if (!isRecord(render)) {
      return undefined;
    }
    const ref = toMediaRef(
      sourceHandle === COMPOSE_OUT_HANDLE ? render.image : render.clean
    );
    return ref?.kind === "image" ? ref : undefined;
  }
  if (sourceHandle === COMPOSE_DIRECTIONS_OUT_HANDLE) {
    // Text, live from the scene's marks: no render needed.
    return composeDirections(sourceNode.data);
  }
  if (sourceHandle === LLM_OUT_HANDLE) {
    const datatype = generativeOutDatatype(
      typeof sourceNode.data.kind === "string"
        ? sourceNode.data.kind
        : undefined
    );
    if (datatype === "image" || datatype === "video" || datatype === "audio") {
      // History projects the effective audio take into this device's media field.
      const ref = toMediaRef(sourceNode.data.media ?? sourceNode.data.image);
      return ref?.kind === datatype ? ref : undefined;
    }
    const completion = completions[sourceNode.id];
    return completion && !completion.isStreaming ? completion.text : undefined;
  }
  return undefined;
}
