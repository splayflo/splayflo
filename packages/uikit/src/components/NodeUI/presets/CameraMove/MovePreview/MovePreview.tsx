import { motion, useMotionValue } from "motion/react";
import { useLayoutEffect } from "react";
import {
  StageFrame,
  useSlotSize,
} from "@/components/NodeUI/presets/StageFrame";
import { cn } from "@/utils/cn";
import type { MoveKeyframe } from "../CameraMove.types";
import {
  CAMERA_MOVE_HATCH_TEXT,
  CAMERA_MOVE_NO_IMAGE_TEXT,
  PREVIEW_LENS_SHORT_SIDE_DEG,
  TEST_FRAME_SIZE,
} from "../constants";
import { previewMatrix } from "../utils/previewMatrix";
import { previewPoseAt } from "../utils/previewPoseAt";
import { TestFrame } from "./TestFrame";

const IDENTITY_TRANSFORM = "matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)";
// Copy of the hatching in ParallaxScene/SceneStage/SceneStage.tsx; keep the two in step.
const HATCH_CLASS =
  "bg-[repeating-linear-gradient(135deg,var(--color-badge-danger-bg)_0_6px,transparent_6px_12px)]";

type MovePreviewProps = {
  keyframes: readonly MoveKeyframe[];
  length: number;
  /** Seconds into the shot. */
  time: number;
  imageUrl?: string;
  /** Width over height; unknown or 0 uses the test frame's 9:16. */
  imageAspect?: number;
};

/**
 * The start image seen through the camera at `time`, the move the directions
 * describe (spec, "The preview"):
 * a CSS 3D projection, so no WebGL context is used. Past the image's edges
 * the stage shows Parallax Scene's hatching.
 */
export function MovePreview({
  keyframes,
  length,
  time,
  imageUrl,
  imageAspect,
}: MovePreviewProps) {
  const shape =
    imageUrl !== undefined && imageAspect !== undefined && imageAspect > 0
      ? { width: Math.round(imageAspect * 1000), height: 1000 }
      : TEST_FRAME_SIZE;
  const stage = useSlotSize();
  const matrix = previewMatrix(
    previewPoseAt(keyframes, length, time),
    stage.size,
    PREVIEW_LENS_SHORT_SIDE_DEG
  );
  const css = `matrix3d(${matrix.join(",")})`;
  const transform = useMotionValue(IDENTITY_TRANSFORM);
  useLayoutEffect(() => {
    transform.set(css);
  }, [css, transform]);

  return (
    <div
      className="flex w-full flex-col gap-1.5"
      data-slot="camera-move-preview"
    >
      {/* Spec, "The card": at most 384 px on its long side, however wide the card. */}
      <StageFrame bare capWidth size={shape} sized={false}>
        <div
          className={cn(
            "absolute inset-0 rounded-md [clip-path:inset(0_round_var(--radius-md))]",
            HATCH_CLASS
          )}
          data-slot="camera-move-stage"
          ref={stage.ref}
        >
          <motion.div
            className="absolute inset-0 origin-top-left"
            data-slot="camera-move-plane"
            style={{ transform }}
          >
            {imageUrl === undefined ? (
              <TestFrame />
            ) : (
              // biome-ignore lint/correctness/useImageSize: The plane is sized by the stage, not by the image.
              <img
                alt=""
                className="block size-full select-none object-cover"
                draggable={false}
                src={imageUrl}
              />
            )}
          </motion.div>
        </div>
      </StageFrame>
      <progress
        aria-label="Preview position"
        className={cn(
          "block h-0.5 w-full appearance-none rounded-full border-none bg-glass-inset-bg",
          "[&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-glass-inset-bg",
          "[&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary",
          "[&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-primary"
        )}
        data-slot="camera-move-position"
        max={1}
        value={length > 0 ? time / length : 0}
      />
      <p
        className="text-meta text-muted-foreground"
        data-slot="camera-move-caption"
      >
        <span
          aria-hidden="true"
          className={cn(
            "inline-block h-2.5 w-4 rounded-sm align-[-1px]",
            HATCH_CLASS
          )}
        />{" "}
        {CAMERA_MOVE_HATCH_TEXT}
      </p>
      {imageUrl === undefined ? (
        <p className="text-meta text-muted-foreground">
          {CAMERA_MOVE_NO_IMAGE_TEXT}
        </p>
      ) : null}
    </div>
  );
}
