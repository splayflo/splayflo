import { Input } from "@/components/Input";
import { PoseSlider } from "@/components/NodeUI/CameraPathEditor/PoseSlider";
import type {
  MoveEasing,
  MoveValueField,
  MoveValues,
} from "../CameraMove.types";
import {
  EASING_LABELS,
  MAX_MOVE_NOTE_LENGTH,
  MOVE_EASINGS,
  MOVE_VALUE_LABELS,
  MOVE_VALUE_RANGES,
} from "../constants";
import { formatMoveNumber } from "../utils/formatMoveNumber";
import { shakeWords } from "../utils/shakeWords";
import { ChoiceRow } from "./ChoiceRow";

const ZOOM_LOG_RANGE = {
  min: Math.log2(MOVE_VALUE_RANGES.zoom.min),
  max: Math.log2(MOVE_VALUE_RANGES.zoom.max),
};

function display(field: MoveValueField, value: number): string {
  if (field === "zoom") {
    return `${formatMoveNumber(value, 2)}×`;
  }
  if (field === "shake") {
    if (value === 0) {
      return "Off";
    }
    const words = shakeWords(value);
    return `${formatMoveNumber(value, 1)}× · ${words.word}, ±${words.peak}°`;
  }
  return `${formatMoveNumber(value, 1)}°`;
}

type KeyframePanelProps = {
  /** The camera under the playhead: the keyframe there, or the move between keyframes. */
  values: MoveValues;
  /** The keyframe under the playhead's easing and note; `undefined` between keyframes. */
  keyframe: { easing: MoveEasing; note: string } | undefined;
  /** Nothing can change here (a full timeline between keyframes). */
  locked: boolean;
  /** On frame 0's keyframe: nothing eases into it, so it has no easing. */
  atStart: boolean;
  disabled: boolean;
  onValues: (patch: Partial<MoveValues>) => void;
  onEasing: (easing: MoveEasing) => void;
  onNote: (note: string) => void;
  /** A slide, or typing in the note, ended: its changes were one edit. */
  onGestureEnd: () => void;
};

/**
 * The keyframe under the playhead: pan, tilt, roll, zoom and shake, how the
 * camera eases into it, and what the frame holds there. Between keyframes the
 * sliders show the camera at that moment, and moving one adds a keyframe.
 */
export function KeyframePanel({
  values,
  keyframe,
  locked,
  atStart,
  disabled,
  onValues,
  onEasing,
  onNote,
  onGestureEnd,
}: KeyframePanelProps) {
  const off = disabled || locked;
  const slider = (field: MoveValueField) => {
    const range = MOVE_VALUE_RANGES[field];
    const zoom = field === "zoom";
    return (
      <PoseSlider
        disabled={off}
        display={display(field, values[field])}
        key={field}
        label={MOVE_VALUE_LABELS[field]}
        max={zoom ? ZOOM_LOG_RANGE.max : range.max}
        min={zoom ? ZOOM_LOG_RANGE.min : range.min}
        onChange={(next) => {
          const patch: Partial<MoveValues> = {};
          patch[field] = zoom
            ? Number(
                Math.min(range.max, Math.max(range.min, 2 ** next)).toFixed(2)
              )
            : next;
          onValues(patch);
        }}
        onCommit={onGestureEnd}
        step={zoom ? 0.01 : range.step}
        value={zoom ? Math.log2(values.zoom) : values[field]}
        visualScale={
          zoom || field === "shake"
            ? undefined
            : {
                mode: "major",
                marks: [range.min, 0, range.max],
                reference: 0,
                formatLabel: (value) => `${value}°`,
              }
        }
      />
    );
  };
  return (
    <div className="grid gap-3" data-slot="camera-move-keyframe">
      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        {slider("pan")}
        {slider("tilt")}
        {slider("roll")}
        {slider("zoom")}
      </div>
      {slider("shake")}
      <ChoiceRow
        disabled={disabled || keyframe === undefined || atStart}
        label="Easing"
        labels={EASING_LABELS}
        onPick={onEasing}
        options={MOVE_EASINGS}
        value={keyframe?.easing ?? "easeInOut"}
      />
      <label className="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-2">
        <span className="text-meta text-muted-foreground">Frames</span>
        <Input
          aria-label="Frames"
          className="h-7 font-sans text-meta"
          disabled={disabled || keyframe === undefined}
          maxLength={MAX_MOVE_NOTE_LENGTH}
          onBlur={onGestureEnd}
          onChange={(event) => onNote(event.target.value)}
          placeholder={
            keyframe === undefined
              ? "Move onto a keyframe to name what it frames"
              : "What the frame holds here: the open doorway"
          }
          value={keyframe?.note ?? ""}
        />
      </label>
    </div>
  );
}
