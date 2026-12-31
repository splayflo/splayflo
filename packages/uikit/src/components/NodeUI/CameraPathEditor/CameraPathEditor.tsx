import {
  CAMERA_TRAJECTORY_LIMITS,
  cameraTrajectoryIssue,
} from "@splayflo/models";
import { type AnimationPlaybackControls, animate } from "motion/react";
import * as React from "react";
import { NodeAction } from "@/components/NodeUI/Node";
import { formatClock } from "@/components/NodeUI/utils/formatClock";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/Select";
import { Pause, Play, Trash2 } from "@/icons";
import { cn } from "@/utils/cn";
import { AzimuthDial } from "./AzimuthDial/AzimuthDial";
import { CameraTimeline } from "./CameraTimeline/CameraTimeline";
import { CAMERA_DISTANCE_RANGE } from "./constants";
import { PoseSlider } from "./PoseSlider";
import type { CameraPathEditorProps, CameraPose, PlayheadPlace } from "./types";
import { azimuthViewLabel } from "./utils/azimuthViewLabel";
import { describePlayhead } from "./utils/describePlayhead";
import { interpolatePose } from "./utils/interpolatePose";
import { keyframeIndexAt } from "./utils/keyframeIndexAt";
import { moveKeyframeTime } from "./utils/moveKeyframeTime";
import { removeKeyframe } from "./utils/removeKeyframe";
import { resampleKeyframes } from "./utils/resampleKeyframes";
import { setPoseAtTime } from "./utils/setPoseAtTime";

// three.js is large; it loads with the first stage, not with the app.
const CameraStage = React.lazy(() =>
  import("./CameraStage/CameraStage").then((module) => ({
    default: module.CameraStage,
  }))
);

const { minKeyframes, maxKeyframes, minElevation, maxElevation } =
  CAMERA_TRAJECTORY_LIMITS;

const KEYFRAME_COUNTS = Array.from(
  { length: maxKeyframes - minKeyframes + 1 },
  (_, index) => minKeyframes + index
);

const LABEL_CLASS = "text-meta text-muted-foreground";
const VALUE_CLASS = "font-mono text-meta text-foreground tabular-nums";
const STAGE_BOX_CLASS =
  "h-60 w-full rounded-field border border-glass-inset-border bg-glass-inset-bg";

function statusText(
  place: PlayheadPlace,
  count: number,
  full: boolean
): string {
  if (place.kind === "on") {
    return `Keyframe ${place.index + 1} of ${count} — move the camera to change it`;
  }
  if (full) {
    return `fal takes at most ${maxKeyframes} keyframes — move onto one to change it`;
  }
  if (place.kind === "between") {
    return `Between keyframes ${place.after + 1} and ${place.after + 2} — move the camera to add one`;
  }
  return place.kind === "before"
    ? "The camera holds its first pose until here — move it to add a keyframe"
    : "The camera holds its last pose from here to the end — move it to add a keyframe";
}

/**
 * Edits a camera path the way fal's camera widget does: a 3D stage with the
 * camera on it, a keyframe timeline, and azimuth, elevation and distance
 * controls. Moving the camera changes the keyframe under the playhead, or
 * adds one there. Controlled: every edit goes out through `onChange`.
 */
export function CameraPathEditor({
  value,
  onChange,
  onGestureEnd,
  durations,
  imageUrl,
  imageAspect,
  disabled,
  className,
}: CameraPathEditorProps) {
  const { keyframes, duration } = value;
  const [playhead, setPlayhead] = React.useState(() => keyframes[0]?.time ?? 0);
  const [playing, setPlaying] = React.useState(false);
  const playback = React.useRef<AnimationPlaybackControls | null>(null);

  const stop = React.useCallback(() => {
    playback.current?.stop();
    playback.current = null;
    setPlaying(false);
  }, []);
  React.useEffect(() => () => playback.current?.stop(), []);

  const endGesture = () => onGestureEnd?.();
  const activeIndex = keyframeIndexAt(keyframes, playhead);
  const pose = React.useMemo(
    () => interpolatePose(keyframes, playhead),
    [keyframes, playhead]
  );
  const place = describePlayhead(keyframes, playhead);
  const full = keyframes.length >= maxKeyframes;
  const durationOptions = durations.includes(duration)
    ? durations
    : [...durations, duration].sort((a, b) => a - b);

  const seek = (time: number) => {
    stop();
    setPlayhead(time);
  };

  const editPose = (next: CameraPose, transient: boolean) => {
    stop();
    const result = setPoseAtTime(keyframes, playhead, next);
    // A move past fal's limits (its azimuth travel cap) is not taken, so the
    // editor never hands its host a path fal would refuse.
    if (
      result !== undefined &&
      cameraTrajectoryIssue(result.keyframes) === undefined
    ) {
      onChange({ keyframes: result.keyframes, duration }, { transient });
    }
  };

  const togglePlay = () => {
    if (playing) {
      stop();
      return;
    }
    const from = playhead >= 1 ? 0 : playhead;
    setPlaying(true);
    playback.current = animate(from, 1, {
      duration: (1 - from) * duration,
      ease: "linear",
      onUpdate: setPlayhead,
      onComplete: () => {
        playback.current = null;
        setPlaying(false);
      },
    });
  };

  return (
    // `nokey`: React Flow moves a selected card on arrow keys unless the
    // event comes from an input or from inside `.nokey`, and the timeline,
    // dial and sliders all take arrow keys.
    <div
      className={cn("nokey flex flex-col gap-3", className)}
      data-slot="camera-path-editor"
    >
      <React.Suspense fallback={<div className={STAGE_BOX_CLASS} />}>
        <CameraStage
          activeIndex={activeIndex}
          disabled={disabled}
          imageAspect={imageAspect}
          imageUrl={imageUrl}
          keyframes={keyframes}
          onGestureEnd={endGesture}
          onPoseChange={(next) => editPose(next, true)}
          pose={pose}
        />
      </React.Suspense>

      <div className="flex flex-col gap-1.5">
        <CameraTimeline
          activeIndex={activeIndex}
          disabled={disabled}
          keyframes={keyframes}
          onGestureEnd={endGesture}
          onMoveKeyframe={(index, time) => {
            stop();
            const moved = moveKeyframeTime(keyframes, index, time);
            onChange({ keyframes: [...moved], duration }, { transient: true });
            setPlayhead(moved[index]?.time ?? time);
          }}
          onSeek={seek}
          playhead={playhead}
          valueText={`${formatClock(playhead * duration)} of ${formatClock(duration)}`}
        />
        <div className="flex items-center gap-2">
          <NodeAction
            aria-label={playing ? "Pause" : "Play"}
            disabled={disabled}
            onClick={togglePlay}
          >
            {playing ? <Pause /> : <Play />}
          </NodeAction>
          <span className={VALUE_CLASS} data-slot="camera-path-clock">
            {`${formatClock(playhead * duration)} / ${formatClock(duration)}`}
          </span>
          <div className="ml-auto flex items-center gap-1.5">
            <span className={LABEL_CLASS}>Keyframes</span>
            <Select
              disabled={disabled}
              onValueChange={(next) => {
                stop();
                onChange({
                  keyframes: resampleKeyframes(keyframes, Number(next)),
                  duration,
                });
              }}
              value={String(keyframes.length)}
            >
              <SelectTrigger
                aria-label="Keyframes"
                className="w-auto"
                size="xs"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {KEYFRAME_COUNTS.map((count) => (
                  <SelectItem key={count} value={String(count)}>
                    {count}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className={LABEL_CLASS}>Duration</span>
            <Select
              disabled={disabled}
              onValueChange={(next) =>
                onChange({ keyframes, duration: Number(next) })
              }
              value={String(duration)}
            >
              <SelectTrigger aria-label="Duration" className="w-auto" size="xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {durationOptions.map((seconds) => (
                  <SelectItem key={seconds} value={String(seconds)}>
                    {`${seconds}s`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <NodeAction
              aria-label="Delete keyframe"
              disabled={
                disabled ||
                activeIndex === -1 ||
                keyframes.length <= minKeyframes
              }
              onClick={() => {
                onChange({
                  keyframes: [...removeKeyframe(keyframes, activeIndex)],
                  duration,
                });
              }}
              title={
                keyframes.length <= minKeyframes
                  ? `A path needs at least ${minKeyframes} keyframes`
                  : "Delete the keyframe under the playhead"
              }
              tone="danger"
            >
              <Trash2 />
            </NodeAction>
          </div>
        </div>
        <p
          className={cn(
            "text-meta leading-snug",
            full && place.kind !== "on"
              ? "text-badge-warning-text"
              : "text-primary"
          )}
          data-slot="camera-path-status"
        >
          {statusText(place, keyframes.length, full)}
        </p>
      </div>

      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
        <div className="flex items-center gap-3">
          <AzimuthDial
            disabled={disabled}
            onChange={(azimuth, transient) =>
              editPose({ ...pose, azimuth }, transient)
            }
            onGestureEnd={endGesture}
            value={pose.azimuth}
          />
          <div className="flex min-w-24 flex-col gap-0.5">
            <span className={LABEL_CLASS}>Azimuth</span>
            <span
              className={VALUE_CLASS}
            >{`${Math.round(pose.azimuth)}°`}</span>
            <span className={LABEL_CLASS}>
              {azimuthViewLabel(pose.azimuth)}
            </span>
          </div>
        </div>
        <div className="flex flex-col gap-3">
          <PoseSlider
            disabled={disabled}
            display={`${Math.round(pose.elevation)}°`}
            label="Elevation"
            max={maxElevation}
            min={minElevation}
            onChange={(elevation) => editPose({ ...pose, elevation }, true)}
            onCommit={endGesture}
            step={1}
            value={pose.elevation}
            visualScale={{
              mode: "major",
              marks: [minElevation, 0, maxElevation],
              reference: 0,
              formatLabel: (value) => `${value}°`,
            }}
          />
          <PoseSlider
            disabled={disabled}
            display={pose.distance.toFixed(2)}
            label="Distance"
            max={CAMERA_DISTANCE_RANGE.max}
            min={CAMERA_DISTANCE_RANGE.min}
            onChange={(distance) => editPose({ ...pose, distance }, true)}
            onCommit={endGesture}
            step={CAMERA_DISTANCE_RANGE.step}
            value={pose.distance}
          />
        </div>
      </div>
    </div>
  );
}
