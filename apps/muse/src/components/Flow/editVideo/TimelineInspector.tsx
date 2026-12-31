import {
  Button,
  cn,
  Node as FlowNode,
  SegmentedControl,
  Slider,
} from "@splayflo/uikit";
import {
  ArrowDown,
  ArrowUp,
  MousePointer2,
  Volume2,
  VolumeX,
} from "@splayflo/uikit/icons";
import * as React from "react";
import { FrameField } from "./FrameField";
import { fitEditLayer } from "./fitEditLayer";
import { formatEditTime } from "./formatEditTime";
import type { ClipProperty, SelectedClip, TimelineCommand } from "./types";
import type { EditorProps, useVideoEditor } from "./useVideoEditor";

const VISUAL = { value: "picture", label: "Picture" };
const SOUND = { value: "sound", label: "Audio" };
const TIMING = { value: "timing", label: "Timing" };
const SECTIONS = [VISUAL, SOUND, TIMING];
const AUDIO_SECTIONS = [SOUND, TIMING];
const SPEEDS = [0.5, 1, 1.5, 2];

function ClipSpeed({
  span,
  room,
  value,
  disabled,
  onChange,
}: {
  span: number;
  room: number;
  value: number;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  // SegmentedControl watches the item list for layout changes. Node status
  // updates during rendering do not change the available speeds.
  const items = React.useMemo(
    () =>
      SPEEDS.map((speed) => ({
        value: String(speed),
        label: `${speed}×`,
        disabled: Math.ceil(span / speed - 1e-9) > room,
      })),
    [room, span]
  );
  return (
    <SegmentedControl
      disabled={disabled}
      items={items}
      onValueChange={onChange}
      value={String(value)}
    />
  );
}

function ClipParameter({
  selected,
  command,
  property,
  label,
  value,
  disabled,
  min = 0,
  max = 100,
  fps,
}: {
  selected: SelectedClip;
  command: TimelineCommand;
  property: ClipProperty;
  label: string;
  value: number;
  disabled: boolean;
  min?: number;
  max?: number;
  fps?: number;
}) {
  const amount = fps ? value : value * 100;
  const format = (n: number) =>
    fps ? `${(n / fps).toFixed(2)} s` : `${Math.round(n)}%`;
  const apply = (n: number, preview: boolean) =>
    command(
      selected.kind,
      { type: "set", property, id: selected.id, value: fps ? n : n / 100 },
      preview
    );
  return (
    <div
      className={cn("grid min-w-0 gap-1", disabled && "text-muted-foreground")}
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <span>{label}</span>
        <span className="rounded bg-glass-inset-bg px-1.5 py-0.5 font-mono text-meta tabular-nums">
          {format(amount)}
        </span>
      </div>
      <Slider
        aria-label={label}
        disabled={disabled}
        formatValue={format}
        max={max}
        min={min}
        onValueChange={([n]) => apply(n, true)}
        onValueCommit={([n]) => apply(n, false)}
        step={1}
        value={[amount]}
      />
    </div>
  );
}

export function TimelineInspector({
  canPosition,
  editor,
  settings,
  currentFrame,
  inside,
  command,
}: {
  canPosition: boolean;
  editor: ReturnType<typeof useVideoEditor>;
  settings: EditorProps;
  currentFrame: () => number;
  inside: boolean;
  command: TimelineCommand;
}) {
  const [section, show] = React.useState("picture");
  const { locked, selected, model, original, ripple } = editor;
  const { fps } = settings.sources;
  if (!selected) {
    return (
      <div className="grid min-h-full content-center justify-items-center gap-3 p-5 text-center text-muted-foreground text-xs">
        <MousePointer2 size={20} />
        <p>Select a clip to adjust its picture, timing, or sound.</p>
      </div>
    );
  }
  const { clip, index, id, kind } = selected;
  const video = "edgeId" in clip;
  const source = video ? original.index.get(clip.edgeId) : undefined;
  const track =
    source !== undefined ? settings.sources.tracks[source] : undefined;
  const name = video ? settings.clips[source ?? 0].label : clip.media.name;
  const tab = !video && section === "picture" ? "sound" : section;
  const lanes = model[kind];
  const lane = lanes[index];
  const i = lane.clips.findIndex((item) => item.id === id);
  const next = lane.clips[i + 1]?.start ?? Number.POSITIVE_INFINITY;
  const maxLength = Math.max(
    1,
    Math.ceil((clip.available - clip.offset) / clip.speed)
  );
  const adjust = { selected, command, disabled: locked };
  const move = (step: number) =>
    command(kind, { type: "move", index: index + step, id, start: clip.start });
  const place = video
    ? fitEditLayer(
        clip,
        settings.sources,
        track?.width ?? settings.sources.width,
        track?.height ?? settings.sources.height
      )
    : null;
  const prefix = video ? "V" : "A";
  const audioUnavailable = video && !track?.audio && !track?.audioError;
  return (
    <div className="grid min-w-0 gap-4 p-3 lg:p-4">
      <div className="flex min-w-0 items-center gap-2">
        <h3
          className="min-w-0 flex-1 truncate font-medium text-sm"
          title={name}
        >
          {name}
        </h3>
        <span className="font-mono text-meta text-muted-foreground tabular-nums">
          {formatEditTime(clip.length, fps)}
        </span>
      </div>
      <SegmentedControl
        items={video ? SECTIONS : AUDIO_SECTIONS}
        onValueChange={show}
        value={tab}
      />
      {tab === "picture" && video && (
        <div className="grid gap-3">
          <ClipParameter
            {...adjust}
            label="Scale"
            min={10}
            property="scale"
            value={clip.scale}
          />
          <ClipParameter
            {...adjust}
            label="Opacity"
            property="opacity"
            value={clip.opacity}
          />
          <div className="grid gap-2">
            <div className="grid grid-cols-2 gap-2">
              <FrameField
                disabled={locked || !place || place.roomX < 1}
                label="X position (%)"
                max={100}
                min={0}
                onCommit={(value) =>
                  command(kind, {
                    type: "set",
                    id,
                    property: "x",
                    value: value / 100,
                  })
                }
                value={Math.round(100 * clip.x)}
              />
              <FrameField
                disabled={locked || !place || place.roomY < 1}
                label="Y position (%)"
                max={100}
                min={0}
                onCommit={(value) =>
                  command(kind, {
                    type: "set",
                    id,
                    property: "y",
                    value: value / 100,
                  })
                }
                value={Math.round(100 * clip.y)}
              />
            </div>
            <span className="text-meta text-muted-foreground">
              {canPosition
                ? "Drag the visible picture to move it."
                : place && (place.roomX >= 1 || place.roomY >= 1)
                  ? "Position the picture with X and Y."
                  : "Reduce scale to reposition the picture."}
            </span>
          </div>
        </div>
      )}
      {tab === "sound" && (
        <div className="grid gap-3">
          {audioUnavailable ? (
            <p className="text-muted-foreground text-xs">
              This video has no audio.
            </p>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span>{lane.muted ? "Track muted" : "Clip audio"}</span>
                <Button
                  disabled={locked}
                  leftIcon={clip.muted ? VolumeX : Volume2}
                  onClick={() => command(kind, { type: "mute", id })}
                  size="xs"
                  variant={clip.muted ? "surface" : "outline"}
                >
                  <span className="min-w-[11ch]">
                    {clip.muted ? "Unmute clip" : "Mute clip"}
                  </span>
                </Button>
              </div>
              <ClipParameter
                {...adjust}
                label="Volume"
                max={200}
                property="volume"
                value={clip.volume}
              />
              {!video && (
                <>
                  <ClipParameter
                    {...adjust}
                    fps={fps}
                    label="Fade in"
                    max={clip.length}
                    property="fadeIn"
                    value={clip.fadeIn}
                  />
                  <ClipParameter
                    {...adjust}
                    fps={fps}
                    label="Fade out"
                    max={clip.length}
                    property="fadeOut"
                    value={clip.fadeOut}
                  />
                </>
              )}
            </>
          )}
        </div>
      )}
      {tab === "timing" && (
        <div className="grid gap-4">
          {video && (
            <div className="grid gap-2">
              <span className="text-xs">Speed</span>
              <ClipSpeed
                disabled={locked}
                onChange={(value) =>
                  command(kind, { type: "speed", id, speed: Number(value) })
                }
                room={ripple ? Number.POSITIVE_INFINITY : next - clip.start}
                span={Math.min(
                  clip.length * clip.speed - (clip.tailTrim ?? 0),
                  clip.available - clip.offset
                )}
                value={clip.speed}
              />
            </div>
          )}
          <fieldset
            className="grid min-w-0 grid-cols-2 gap-2"
            disabled={locked}
          >
            <FrameField
              label="Start frame"
              max={Math.max(original.length, clip.start) + clip.available}
              min={0}
              onCommit={(start) =>
                command(kind, { type: "move", id, index, start })
              }
              value={clip.start}
            />
            <FrameField
              label="Frames"
              max={ripple ? maxLength : Math.min(maxLength, next - clip.start)}
              min={1}
              onCommit={(length) =>
                command(kind, {
                  type: "trim",
                  edge: "end",
                  id,
                  frame: clip.start + length,
                })
              }
              value={clip.length}
            />
          </fieldset>
          <div className="grid gap-2">
            <span className="text-xs">Trim to playhead</span>
            <div className="grid grid-cols-2 gap-2">
              <Button
                disabled={locked || !inside}
                onClick={() =>
                  command(kind, {
                    type: "trim",
                    edge: "start",
                    id,
                    frame: currentFrame(),
                  })
                }
                size="xs"
                variant="outline"
              >
                Start
              </Button>
              <Button
                disabled={locked || !inside}
                onClick={() =>
                  command(kind, {
                    type: "trim",
                    edge: "end",
                    id,
                    frame: currentFrame(),
                  })
                }
                size="xs"
                variant="outline"
              >
                End
              </Button>
            </div>
          </div>
          <span className="text-meta text-muted-foreground">
            Source starts at {formatEditTime(clip.offset, fps)}
          </span>
        </div>
      )}
      <div className="flex items-center gap-1 border-glass-inset-border border-t pt-3">
        <span className="mr-auto text-muted-foreground text-xs">
          Track {prefix}
          {index + 1}
        </span>
        <FlowNode.Action
          aria-label="Move clip up"
          disabled={locked || !lanes[index + (video ? 1 : -1)]}
          onClick={() => move(video ? 1 : -1)}
          title="Move clip up"
        >
          <ArrowUp />
        </FlowNode.Action>
        <FlowNode.Action
          aria-label="Move clip down"
          disabled={locked || !lanes[index + (video ? -1 : 1)]}
          onClick={() => move(video ? -1 : 1)}
          title="Move clip down"
        >
          <ArrowDown />
        </FlowNode.Action>
      </div>
    </div>
  );
}
