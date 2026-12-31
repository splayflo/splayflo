export const REPLACE_IN_HANDLE = "replace-in";
export const REPLACE_OUT_HANDLE = "replace-out";
export const MEDIA_IMAGE_OUT_HANDLE = "media-image-out";
export const MEDIA_AUDIO_OUT_HANDLE = "media-audio-out";
export const MEDIA_VIDEO_OUT_HANDLE = "media-video-out";
export const VIEWER_DATA_HANDLE = "viewer-data";
export {
  LLM_DATA_HANDLE,
  LLM_MODEL_HANDLE,
  LLM_OUT_HANDLE,
  LLM_SYSTEM_HANDLE,
  LLM_USER_HANDLE,
  TEXT_EDITOR_IMPORT_HANDLE,
  TEXT_EDITOR_OUT_HANDLE,
} from "@splayflo/wire";
export const COALESCE_PRIMARY_HANDLE = "coalesce-primary";
export const COALESCE_FALLBACK_HANDLE = "coalesce-fallback";
export const COALESCE_OUT_HANDLE = "coalesce-out";
export const MERGE_IN_HANDLE = "merge-in";
export const MERGE_OUT_HANDLE = "merge-out";
export const EDIT_VIDEO_IN_HANDLE = "edit-video-in";
export const EDIT_VIDEO_OUT_HANDLE = "edit-video-out";
export const MERGE_VIDEO_IN_HANDLE = "merge-video-in";
export const MERGE_VIDEO_OUT_HANDLE = "merge-video-out";
export const VIDEO_UPSCALE_IN_HANDLE = "video-upscale-in";
export const VIDEO_UPSCALE_OUT_HANDLE = "video-upscale-out";
export {
  CAPTURE_FRAME_IN,
  CAPTURE_FRAME_KIND,
  CAPTURE_FRAME_OUT,
  IMAGE_UPSCALE_IN as IMAGE_UPSCALE_IN_HANDLE,
  IMAGE_UPSCALE_OUT as IMAGE_UPSCALE_OUT_HANDLE,
  MODEL3D_PROMPT_IN as MODEL3D_PROMPT_HANDLE,
  SEGMENT_IMAGE_CUTOUT,
  SEGMENT_IMAGE_IN,
  SEGMENT_IMAGE_MASK,
} from "@splayflo/flow";
export const MODEL3D_IN_HANDLE = "model3d-in";
export const MODEL3D_OUT_HANDLE = "model3d-out";
export const MODEL_VIEW_IN_HANDLE = "model-view-in";
export const MODEL_VIEW_OUT_HANDLE = "model-view-out";
/** Model View's Model passed on, on its Model row's right edge. */
export const MODEL_VIEW_MODEL_OUT_HANDLE = "model-view-model-out";
export const OBJECT3D_MODEL_OUT_HANDLE = "object3d-model-out";
export const OBJECT3D_VIEW_OUT_HANDLE = "object3d-view-out";
// The Scene socket keeps the id the single Inputs socket had, so old wires
// stay attached.
export const PARALLAX_SCENE_LAYERS_HANDLE = "parallax-scene-in";
export const PARALLAX_SCENE_OBJECTS_HANDLE = "parallax-scene-objects";
export const PARALLAX_SCENE_DEPTH_HANDLE = "parallax-scene-depth";
export const PARALLAX_SCENE_OUT_HANDLE = "parallax-scene-out";
export const PARALLAX_SCENE_START_FRAME_HANDLE = "parallax-scene-start-frame";
export const PARALLAX_SCENE_END_FRAME_HANDLE = "parallax-scene-end-frame";
export const DEPTH_LIGHT_PICTURE_HANDLE = "depth-light-picture";
export const DEPTH_LIGHT_DEPTH_HANDLE = "depth-light-depth";
export const DEPTH_LIGHT_OUT_HANDLE = "depth-light-out";
export const DEPTH_LIGHT_START_FRAME_HANDLE = "depth-light-start-frame";
export const DEPTH_LIGHT_END_FRAME_HANDLE = "depth-light-end-frame";
export const IMAGE_TRANSITION_IN_HANDLE = "image-transition-in";
export const IMAGE_TRANSITION_OUT_HANDLE = "image-transition-out";
export const IMAGE_TRANSITION_START_FRAME_HANDLE =
  "image-transition-start-frame";
export const IMAGE_TRANSITION_END_FRAME_HANDLE = "image-transition-end-frame";
export {
  AUDIO_SPEED_AUDIO,
  AUDIO_SPEED_OUT,
  AUDIO_SPEED_VIDEO,
} from "@splayflo/uikit";
export const COMPOSE_IN_HANDLE = "compose-in";
export const COMPOSE_OUT_HANDLE = "compose-out";
export const COMPOSE_CLEAN_OUT_HANDLE = "compose-clean-out";
export const COMPOSE_DIRECTIONS_OUT_HANDLE = "compose-directions-out";
export const REDUCE_IN_HANDLE = "reduce-in";
export const REDUCE_OUT_HANDLE = "reduce-out";
export const CAMERA_PATH_IMAGE_HANDLE = "camera-path-image";
export const CAMERA_PATH_OUT_HANDLE = "camera-path-out";
export const CAMERA_PATH_TEXT_OUT_HANDLE = "camera-path-text-out";
export const CAMERA_MOVE_IMAGE_HANDLE = "camera-move-image";
export const CAMERA_MOVE_TEXT_OUT_HANDLE = "camera-move-text-out";
/** Cinematic Style's one picture. The id is the one the stills input had
 *  (2026-10-13), so wires saved then still land here. */
export const CINEMATIC_STYLE_IMAGE_HANDLE = "cinematic-style-refs";
export const CINEMATIC_STYLE_OUT_HANDLE = "cinematic-style-out";
/** The References output the stills design had; saved wires from it are
 *  dropped on load (`removedSourceHandles`). */
export const CINEMATIC_STYLE_RETIRED_REFS_OUT_HANDLE =
  "cinematic-style-refs-out";
export const CHAT_INPUT_HANDLE = "chat-in";
export const CHAT_CONTEXT_HANDLE = "chat-context";
export const DEPTH_PREVIEW_ORIGINAL_HANDLE = "original";
export const DEPTH_PREVIEW_DEPTH_HANDLE = "depth";
export const WEB_PAGE_PICTURE_HANDLE = "web-page-picture";
export const WEB_PAGE_DEPTH_HANDLE = "web-page-depth";
/** The viewer's pass-through: what its input carries, never the slide on show. */
export const VIEWER_OUT_HANDLE = "viewer-out";

/** Set by the server on responses that the mock LLM adapter produced. */
export const LLM_MOCK_HEADER = "X-Splayflo-Llm-Mock";

export const HANDLE_DATATYPES: Record<string, string> = {
  [CHAT_SEQUENCE_OUT]: "prompt-sequence",
  [SELECT_OUT]: "image-collection",
  [PAIR_OUT]: "frame-pairs",
  [VIDEO_CLIPS_OUT]: "video-collection",
  [REPLACE_OUT_HANDLE]: "image",
  [MEDIA_IMAGE_OUT_HANDLE]: "image",
  [MEDIA_AUDIO_OUT_HANDLE]: "audio",
  [MEDIA_VIDEO_OUT_HANDLE]: "video",
  ...MUSE_TEXT_OUTPUT_DATATYPES,
  [COALESCE_OUT_HANDLE]: "markdown",
  [MERGE_OUT_HANDLE]: "markdown",
  [EDIT_VIDEO_OUT_HANDLE]: "video",
  [MERGE_VIDEO_OUT_HANDLE]: "video",
  [VIDEO_UPSCALE_OUT_HANDLE]: "video",
  [IMAGE_UPSCALE_OUT]: "image",
  [CAPTURE_FRAME_OUT]: "image",
  [SEGMENT_IMAGE_MASK]: "image",
  [SEGMENT_IMAGE_CUTOUT]: "image",
  [MODEL3D_OUT_HANDLE]: "model3d",
  [MODEL_VIEW_OUT_HANDLE]: "image",
  [MODEL_VIEW_MODEL_OUT_HANDLE]: "model3d",
  [OBJECT3D_MODEL_OUT_HANDLE]: "model3d",
  [OBJECT3D_VIEW_OUT_HANDLE]: "image",
  [PARALLAX_SCENE_OUT_HANDLE]: "video",
  [PARALLAX_SCENE_START_FRAME_HANDLE]: "image",
  [PARALLAX_SCENE_END_FRAME_HANDLE]: "image",
  [DEPTH_LIGHT_OUT_HANDLE]: "video",
  [DEPTH_LIGHT_START_FRAME_HANDLE]: "image",
  [DEPTH_LIGHT_END_FRAME_HANDLE]: "image",
  [IMAGE_TRANSITION_OUT_HANDLE]: "video",
  [IMAGE_TRANSITION_START_FRAME_HANDLE]: "image",
  [IMAGE_TRANSITION_END_FRAME_HANDLE]: "image",
  [AUDIO_SPEED_OUT]: "video",
  [TRIM_OUT]: "any",
  [COMPOSE_OUT_HANDLE]: "image",
  [COMPOSE_CLEAN_OUT_HANDLE]: "image",
  [COMPOSE_DIRECTIONS_OUT_HANDLE]: "markdown",
  [REDUCE_OUT_HANDLE]: "markdown",
  [CAMERA_PATH_OUT_HANDLE]: "cameraPath",
  [CAMERA_PATH_TEXT_OUT_HANDLE]: "markdown",
  [CAMERA_MOVE_TEXT_OUT_HANDLE]: "markdown",
  [CINEMATIC_STYLE_OUT_HANDLE]: "markdown",
  [VIEWER_OUT_HANDLE]: "markdown",
};

import {
  CAPTURE_FRAME_OUT,
  CHAT_SEQUENCE_OUT,
  IMAGE_UPSCALE_OUT,
  PAIR_OUT,
  SEGMENT_IMAGE_CUTOUT,
  SEGMENT_IMAGE_MASK,
  SELECT_OUT,
  VIDEO_CLIPS_OUT,
} from "@splayflo/flow";
import { AUDIO_SPEED_OUT, TRIM_OUT } from "@splayflo/uikit";
import { MUSE_TEXT_OUTPUT_DATATYPES } from "@splayflo/wire";
