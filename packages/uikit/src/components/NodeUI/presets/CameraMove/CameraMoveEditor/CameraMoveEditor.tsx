import { useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CameraTimeline } from "@/components/NodeUI/CameraPathEditor/CameraTimeline/CameraTimeline";
import { Node, NodeAction } from "@/components/NodeUI/Node";
import { useOnScreen } from "@/components/NodeUI/presets/useOnScreen/useOnScreen";
import { formatClock } from "@/components/NodeUI/utils/formatClock";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/Select";
import { Pause, Play, Trash2 } from "@/icons";
import type {
  CameraMoveChangeOptions,
  CameraMoves,
  MoveKeyframe,
} from "../CameraMove.types";
import {
  CAMERA_MOVE_LENGTHS,
  CAMERA_MOVE_MIX_WARNING,
  MAX_MOVE_KEYFRAMES,
} from "../constants";
import { MovePreview } from "../MovePreview/MovePreview";
import { cameraMoveDirections } from "../utils/cameraMoveDirections";
import { moveFromFrameZero } from "../utils/moveFromFrameZero";
import { moveValuesAt } from "../utils/moveValuesAt";
import { placeOfPlayhead } from "../utils/placeOfPlayhead";
import { removeMoveKeyframe } from "../utils/removeMoveKeyframe";
import { retimeMoveKeyframe } from "../utils/retimeMoveKeyframe";
import { setMoveValuesAt } from "../utils/setMoveValuesAt";
import { KeyframePanel } from "./KeyframePanel";
import { useMovePlayback } from "./useMovePlayback";

const LABEL_CLASS = "text-meta text-muted-foreground";

export type CameraMoveEditorProps = {
  value: CameraMoves;
  /** The shot's length in seconds: the timeline's span, and part of the directions. */
  length: number;
  onChange: (next: CameraMoves, options?: CameraMoveChangeOptions) => void;
  onLengthChange: (length: number) => void;
  /** A slide, a drag or typing ended: its transient changes were one edit. */
  onGestureEnd?: () => void;
  imageUrl?: string;
  imageAspect?: number;
  playing: boolean;
  onPlayingChange: (playing: boolean) => void;
  /** Asked once, when the card first shows and motion is allowed. */
  onAutoPlay?: () => void;
  disabled?: boolean;
};

/** How many of pan or tilt, roll, zoom and shake the move uses, measured from frame 0. */
function axesUsed(stored: readonly MoveKeyframe[]): number {
  const zero = stored[0];
  if (zero === undefined) {
    return 0;
  }
  const keyframes = stored.map((keyframe) => moveFromFrameZero(keyframe, zero));
  const uses = [
    keyframes.some((keyframe) => keyframe.pan !== 0 || keyframe.tilt !== 0),
    keyframes.some((keyframe) => keyframe.roll !== 0),
    keyframes.some((keyframe) => keyframe.zoom !== 1),
    keyframes.some((keyframe) => keyframe.shake !== 0),
  ];
  return uses.filter(Boolean).length;
}

/**
 * Camera Move's card body: the preview through the lens, a keyframe timeline
 * over the shot, the keyframe under the playhead (pan, tilt, roll, zoom,
 * shake, its easing and what it frames), and the exact directions the output
 * sends. The preview and the directions read the same keyframes. Controlled;
 * the host owns the move, the length and whether it plays.
 */
export function CameraMoveEditor({
  value,
  length,
  onChange,
  onLengthChange,
  onGestureEnd,
  imageUrl,
  imageAspect,
  playing,
  onPlayingChange,
  onAutoPlay,
  disabled = false,
}: CameraMoveEditorProps) {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const visible = useOnScreen(root);
  const reduced = useReducedMotion() ?? false;
  const { time, seek } = useMovePlayback({ length, playing, visible });

  const canAutoPlay = visible && !reduced && !disabled;
  const autoPlay = useRef(onAutoPlay);
  useLayoutEffect(() => {
    autoPlay.current = onAutoPlay;
  });
  // Asked once per mount. A ref outlives an unmount that React replays (dev
  // StrictMode), and the host frees the playing slot when the card leaves, so
  // a card that comes back must ask again.
  const askedToPlay = useRef(false);
  useEffect(
    () => () => {
      askedToPlay.current = false;
    },
    []
  );
  useEffect(() => {
    if (canAutoPlay && !askedToPlay.current) {
      askedToPlay.current = true;
      autoPlay.current?.();
    }
  }, [canAutoPlay]);

  const { keyframes } = value;
  const playhead = length > 0 ? time / length : 0;
  const place = placeOfPlayhead(keyframes, playhead);
  const onIndex = place.kind === "on" ? place.index : -1;
  const current = keyframes[onIndex];
  const full = keyframes.length >= MAX_MOVE_KEYFRAMES;
  const locked = full && place.kind !== "on";
  const endGesture = () => onGestureEnd?.();

  const pause = () => {
    if (playing) {
      onPlayingChange(false);
    }
  };
  const write = (next: MoveKeyframe[], transient: boolean) =>
    onChange({ version: 2, keyframes: next }, { transient });

  return (
    // `nokey`: React Flow moves a selected card on arrow keys unless the
    // event comes from an input or from inside `.nokey`, and the timeline
    // and the sliders take arrow keys.
    <div
      className="nokey grid gap-3"
      data-slot="camera-move-editor"
      ref={setRoot}
    >
      <MovePreview
        imageAspect={imageAspect}
        imageUrl={imageUrl}
        keyframes={keyframes}
        length={length}
        time={time}
      />
      <div className="flex flex-col gap-1.5">
        <CameraTimeline
          activeIndex={onIndex}
          disabled={disabled}
          keyframes={keyframes}
          onGestureEnd={endGesture}
          onMoveKeyframe={(index, at) => {
            pause();
            const moved = retimeMoveKeyframe(keyframes, index, at);
            write([...moved], true);
            seek((moved[index]?.time ?? at) * length);
          }}
          onSeek={(at) => {
            pause();
            seek(at * length);
          }}
          playhead={playhead}
          valueText={`${formatClock(time)} of ${formatClock(length)}`}
        />
        <div className="flex items-center gap-2">
          <NodeAction
            aria-label={playing ? "Pause" : "Play"}
            disabled={disabled}
            onClick={() => onPlayingChange(!playing)}
            shape="icon"
          >
            {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
          </NodeAction>
          <span
            className="font-mono text-foreground text-meta tabular-nums"
            data-slot="camera-move-clock"
          >
            {`${formatClock(time)} / ${formatClock(length)}`}
          </span>
          <div className="ml-auto flex items-center gap-1.5">
            <span className={LABEL_CLASS}>Length</span>
            <Select
              disabled={disabled}
              onValueChange={(next) => onLengthChange(Number(next))}
              value={String(length)}
            >
              <SelectTrigger aria-label="Length" className="w-auto" size="xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CAMERA_MOVE_LENGTHS.map((seconds) => (
                  <SelectItem key={seconds} value={String(seconds)}>
                    {`${seconds} s`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <NodeAction
              aria-label="Delete keyframe"
              disabled={disabled || onIndex <= 0}
              onClick={() =>
                write([...removeMoveKeyframe(keyframes, onIndex)], false)
              }
              title={
                onIndex === 0
                  ? "Frame 0 is the start image: its keyframe stays"
                  : "Delete the keyframe under the playhead"
              }
              tone="danger"
            >
              <Trash2 />
            </NodeAction>
          </div>
        </div>
      </div>
      <KeyframePanel
        atStart={onIndex === 0}
        disabled={disabled}
        keyframe={current}
        locked={locked}
        onEasing={(easing) =>
          write(
            keyframes.map((keyframe, index) =>
              index === onIndex ? { ...keyframe, easing } : keyframe
            ),
            false
          )
        }
        onGestureEnd={endGesture}
        onNote={(note) =>
          write(
            keyframes.map((keyframe, index) =>
              index === onIndex ? { ...keyframe, note } : keyframe
            ),
            true
          )
        }
        onValues={(patch) => {
          pause();
          const result = setMoveValuesAt(keyframes, playhead, patch);
          if (result !== undefined) {
            write(result.keyframes, true);
            seek((result.keyframes[result.index]?.time ?? playhead) * length);
          }
        }}
        values={current ?? moveValuesAt(keyframes, playhead)}
      />
      {axesUsed(keyframes) > 1 ? (
        <div data-slot="camera-move-mix-warning">
          <Node.StatusPanel tone="muted">
            {CAMERA_MOVE_MIX_WARNING}
          </Node.StatusPanel>
        </div>
      ) : null}
      <p
        className="whitespace-pre-wrap rounded-field bg-glass-inset-bg px-2.5 py-2 text-meta text-muted-foreground"
        data-slot="camera-move-words"
      >
        {/* Moves it cannot trust send nothing, so there are no directions. */}
        {disabled ? "—" : cameraMoveDirections(value, length)}
      </p>
    </div>
  );
}
