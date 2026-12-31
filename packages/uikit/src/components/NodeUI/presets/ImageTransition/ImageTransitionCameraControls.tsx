import { SceneNumberField } from "@/components/NodeUI/presets/ParallaxScene/SceneNumberField/SceneNumberField";
import type { ImageTransitionFraming } from "./ImageTransition.types";
import { ImageTransitionParameter } from "./ImageTransitionParameter";
import { coverImageTransitionFraming } from "./utils/coverImageTransitionFraming";

/** The same linked image frame is edited from an image or its neighboring transition. */
export function ImageTransitionCameraControls({
  label,
  frame,
  onChange,
  onCommit,
  fit = { x: 1, y: 1 },
}: {
  label: "Start" | "End" | "Arrival" | "Departure";
  frame: ImageTransitionFraming;
  onChange: (patch: Partial<ImageTransitionFraming>) => void;
  onCommit: () => void;
  fit?: { x: number; y: number };
}) {
  const near = coverImageTransitionFraming({ ...frame, x: 0, y: 0 }, fit, 1, 0);
  const far = coverImageTransitionFraming({ ...frame, x: 1, y: 1 }, fit, 1, 0);
  return (
    <div
      className="flex flex-col gap-3"
      data-slot="image-transition-camera-controls"
    >
      <p className="text-meta text-muted-foreground">
        Pan the frame center, then add rotation or deformation. Edges auto-fill
        throughout the move.
      </p>
      <ImageTransitionParameter
        compact
        help="Camera crop. Zoom above 1× to reposition the frame center."
        label={`${label} zoom`}
        max={8}
        min={1}
        onChange={(zoom) => onChange({ zoom })}
        onCommit={onCommit}
        step={0.01}
        unit="×"
        value={frame.zoom}
      />
      <SceneNumberField
        disabled={near.x === far.x}
        label={`${label} center X`}
        onChange={(x) => onChange({ x: x / 100 })}
        onCommit={onCommit}
        range={{ min: near.x * 100, max: far.x * 100 }}
        step={0.1}
        unit="%"
        value={frame.x * 100}
      />
      <SceneNumberField
        disabled={near.y === far.y}
        label={`${label} center Y`}
        onChange={(y) => onChange({ y: y / 100 })}
        onCommit={onCommit}
        range={{ min: near.y * 100, max: far.y * 100 }}
        step={0.1}
        unit="%"
        value={frame.y * 100}
      />
      <ImageTransitionParameter
        compact
        help="Rotate the image clockwise or counterclockwise. The camera covers exposed edges."
        label={`${label} rotation`}
        max={360}
        min={-360}
        onChange={(rotation) => onChange({ rotation })}
        onCommit={onCommit}
        step={1}
        unit="°"
        value={frame.rotation ?? 0}
      />
      <ImageTransitionParameter
        compact
        help="Stretch the picture horizontally. 100% keeps its original proportions."
        label={`${label} width`}
        max={400}
        min={25}
        onChange={(stretchX) => onChange({ stretchX: stretchX / 100 })}
        onCommit={onCommit}
        step={1}
        unit="%"
        value={(frame.stretchX ?? 1) * 100}
      />
      <ImageTransitionParameter
        compact
        help="Stretch the picture vertically. 100% keeps its original proportions."
        label={`${label} height`}
        max={400}
        min={25}
        onChange={(stretchY) => onChange({ stretchY: stretchY / 100 })}
        onCommit={onCommit}
        step={1}
        unit="%"
        value={(frame.stretchY ?? 1) * 100}
      />
      <ImageTransitionParameter
        compact
        help="Bend the picture smoothly; negative values bend the opposite way."
        label={`${label} bend`}
        max={100}
        min={-100}
        onChange={(bend) => onChange({ bend: bend / 100 })}
        onCommit={onCommit}
        step={1}
        unit="%"
        value={(frame.bend ?? 0) * 100}
      />
      <ImageTransitionParameter
        compact
        help="Smooth animated noise deforms the pixels. Its strength changes from the image's start frame to its end frame."
        label={`${label} noise`}
        max={100}
        min={0}
        onChange={(noise) => onChange({ noise: noise / 100 })}
        onCommit={onCommit}
        step={1}
        unit="%"
        value={(frame.noise ?? 0) * 100}
      />
    </div>
  );
}
