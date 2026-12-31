import { Button } from "@/components/Button";
import {
  HOME_KEY,
  LENS_ZOOM_RANGE,
  POSITION_LIMIT,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  CameraKey,
  SceneEdit,
  SceneEditOptions,
  SceneFrame,
  SceneMoment,
  SceneMove,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { SceneNumberField } from "@/components/NodeUI/presets/ParallaxScene/SceneNumberField/SceneNumberField";
import { useSlideGesture } from "@/components/NodeUI/presets/ParallaxScene/useSlideGesture/useSlideGesture";
import { aimFromDegrees } from "@/components/NodeUI/presets/ParallaxScene/utils/aimFromDegrees";
import { cameraDegrees } from "@/components/NodeUI/presets/ParallaxScene/utils/cameraDegrees";
import { keyAt } from "@/components/NodeUI/presets/ParallaxScene/utils/keyAt";
import { withKey } from "@/components/NodeUI/presets/ParallaxScene/utils/withKey";

/** Just inside straight sideways, as `aimFromDegrees` holds it. */
const DEGREES_RANGE = { min: -89.9, max: 89.9 };
const POSITION_RANGE = { min: -POSITION_LIMIT, max: POSITION_LIMIT };

type CameraPanelProps = {
  frame: SceneFrame | null;
  move: SceneMove;
  moment: SceneMoment | null;
  onEdit: (edit: SceneEdit, options: SceneEditOptions) => void;
  onGestureEnd: () => void;
};

/**
 * The shown keyframe's camera, typed (spec, "Full screen"): Pan and Tilt in
 * degrees, Lens in mm, Across, Up and Forward in meters, each with a reset,
 * and Reset to home. Editing one keyframe never touches the other. Without
 * a usable depth map the position stays put, but its resets still work.
 */
export function CameraPanel({
  frame,
  move,
  moment,
  onEdit,
  onGestureEnd,
}: CameraPanelProps) {
  const slide = useSlideGesture(onGestureEnd);
  if (!moment) {
    return (
      <section aria-label="Camera" className="flex flex-col gap-2">
        <h3 className="font-medium text-xs">Camera</h3>
        <p className="text-meta text-muted-foreground">Press Start or End</p>
      </section>
    );
  }
  const key = keyAt(move.camera, moment);
  const set = (next: CameraKey, field: string | null) =>
    onEdit(
      {
        kind: "move",
        move: { ...move, camera: withKey(move.camera, moment, next) },
      },
      field ? { gesture: slide.gesture(`camera-${moment}-${field}`) } : {}
    );
  const degrees = frame ? cameraDegrees(key, frame.view) : null;
  const lens = move.paintingLens;
  const position = [
    { field: "x", label: "Across" },
    { field: "y", label: "Up" },
    { field: "z", label: "Forward" },
  ] satisfies readonly { field: "x" | "y" | "z"; label: string }[];

  return (
    <section aria-label="Camera" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-medium text-xs">Camera</h3>
        <Button onClick={() => set(HOME_KEY, null)} size="xs" variant="outline">
          Reset to home
        </Button>
      </div>
      {/* While the scene reloads there is no frame: every field goes, not
          only the two that need its view, so none moves up and back. */}
      {frame && degrees ? (
        <>
          <SceneNumberField
            label="Pan"
            onChange={(pan) =>
              set(
                {
                  ...key,
                  aimX: aimFromDegrees({ pan, tilt: degrees.tilt }, frame.view)
                    .aimX,
                },
                "pan"
              )
            }
            onCommit={slide.end}
            onReset={() => set({ ...key, aimX: 0 }, null)}
            range={DEGREES_RANGE}
            step={0.1}
            unit="°"
            value={degrees.pan}
          />
          <SceneNumberField
            label="Tilt"
            onChange={(tilt) =>
              set(
                {
                  ...key,
                  aimY: aimFromDegrees({ pan: degrees.pan, tilt }, frame.view)
                    .aimY,
                },
                "tilt"
              )
            }
            onCommit={slide.end}
            onReset={() => set({ ...key, aimY: 0 }, null)}
            range={DEGREES_RANGE}
            step={0.1}
            unit="°"
            value={degrees.tilt}
          />
          <SceneNumberField
            label="Lens"
            onChange={(mm) => set({ ...key, zoom: mm / lens }, "lens")}
            onCommit={slide.end}
            onReset={() => set({ ...key, zoom: 1 }, null)}
            range={{
              min: LENS_ZOOM_RANGE.min * lens,
              max: LENS_ZOOM_RANGE.max * lens,
            }}
            step={1}
            unit="mm"
            value={key.zoom * lens}
          />
          {position.map(({ field, label }) => (
            <SceneNumberField
              disabled={frame.cameraLocked}
              key={field}
              label={label}
              onChange={(meters) => set({ ...key, [field]: meters }, field)}
              onCommit={slide.end}
              onReset={() => set({ ...key, [field]: 0 }, null)}
              range={POSITION_RANGE}
              step={0.1}
              unit="m"
              value={key[field]}
            />
          ))}
        </>
      ) : null}
    </section>
  );
}
