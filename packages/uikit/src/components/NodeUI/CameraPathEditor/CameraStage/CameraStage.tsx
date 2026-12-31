import type { CameraKeyframe } from "@splayflo/models";
import * as React from "react";
import type { CameraPose } from "@/components/NodeUI/CameraPathEditor/types";
import { useResolvedAppTheme } from "@/stores/theme";
import { cn } from "@/utils/cn";
import { createStageWorld, type StageWorld } from "./createStageWorld";
import { readStagePalette } from "./readStagePalette";

export type CameraStageProps = {
  keyframes: readonly CameraKeyframe[];
  /** The pose at the playhead: where the camera stands on the stage. */
  pose: CameraPose;
  activeIndex: number;
  imageUrl?: string;
  imageAspect?: number;
  disabled?: boolean;
  onPoseChange: (pose: CameraPose) => void;
  onGestureEnd: () => void;
  className?: string;
};

/**
 * The 3D view of a camera path. It owns no state: the scene is rebuilt from
 * props, and a drag or scroll on the camera reports poses back up. Without
 * WebGL it says so, and the dial and sliders still edit the path.
 */
export function CameraStage(props: CameraStageProps) {
  const {
    keyframes,
    pose,
    activeIndex,
    imageUrl,
    imageAspect,
    className,
    disabled,
  } = props;
  const hostRef = React.useRef<HTMLDivElement>(null);
  const worldRef = React.useRef<StageWorld | null>(null);
  const latest = React.useRef(props);
  const [unavailable, setUnavailable] = React.useState(false);
  const theme = useResolvedAppTheme();

  React.useLayoutEffect(() => {
    latest.current = props;
  });

  React.useEffect(() => {
    const host = hostRef.current;
    if (host === null) {
      return;
    }
    // A canvas per mount: a context the last mount lost cannot be reused.
    const canvas = document.createElement("canvas");
    canvas.className = "block size-full rounded-[inherit]";
    canvas.setAttribute("aria-hidden", "true");
    host.prepend(canvas);
    let world: StageWorld;
    try {
      world = createStageWorld(host, canvas, {
        onPoseChange: (next) => latest.current.onPoseChange(next),
        onGestureEnd: () => latest.current.onGestureEnd(),
        isDisabled: () => latest.current.disabled === true,
        currentPose: () => latest.current.pose,
      });
    } catch {
      canvas.remove();
      setUnavailable(true);
      return;
    }
    worldRef.current = world;
    return () => {
      worldRef.current = null;
      world.dispose();
      canvas.remove();
    };
  }, []);

  // Runs again when the theme flips: the tokens resolve to new colors.
  React.useEffect(() => {
    const host = hostRef.current;
    if (host !== null) {
      worldRef.current?.setPalette(readStagePalette(host));
    }
  }, [theme]);

  React.useEffect(() => {
    worldRef.current?.setPath(keyframes, pose, activeIndex);
  }, [keyframes, pose, activeIndex]);

  React.useEffect(() => {
    worldRef.current?.setImage(imageUrl, imageAspect);
  }, [imageUrl, imageAspect]);

  return (
    <div
      aria-label="3D view of the camera path"
      className={cn(
        // nodrag/nopan/nowheel keep React Flow from moving the card or the
        // canvas while a gesture belongs to the stage.
        "nodrag nopan nowheel relative h-60 w-full touch-none select-none rounded-field border border-glass-inset-border bg-glass-inset-bg",
        "data-[drag=camera]:cursor-grabbing data-[hover=camera]:cursor-grab",
        disabled && "opacity-60",
        className
      )}
      data-slot="camera-stage"
      ref={hostRef}
      role="img"
    >
      {unavailable ? (
        <p className="absolute inset-0 grid place-items-center p-4 text-center text-muted-foreground text-xs">
          The 3D stage needs WebGL, which this browser has turned off. The
          controls below still edit the path.
        </p>
      ) : (
        <p className="pointer-events-none absolute inset-x-2 bottom-2 w-fit rounded-md bg-glass-bg/80 px-2 py-1 text-[0.625rem] text-muted-foreground leading-snug">
          Drag the camera to move it · scroll on it for distance · drag
          elsewhere to look around
        </p>
      )}
    </div>
  );
}
