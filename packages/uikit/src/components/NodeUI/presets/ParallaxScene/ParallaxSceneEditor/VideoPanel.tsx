import { AnimatePresence } from "motion/react";
import type { ReactNode } from "react";
import { ExpandBlock } from "@/components/ExpandBlock";
import {
  FRAME_RATE_OPTIONS,
  MOTION_OPTIONS,
  PARALLAX_DURATION_RANGE,
  PARALLAX_FPS_OPTIONS,
  PARALLAX_OUTPUT_SIZES,
  PARALLAX_RAMP_RANGE,
  PLAYS_OPTIONS,
  RESOLUTION_OPTIONS,
  SHAPE_OPTIONS,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import { LabelledSlider } from "@/components/NodeUI/presets/ParallaxScene/LabelledSlider/LabelledSlider";
import type {
  SceneEdit,
  SceneEditOptions,
  SceneMove,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { SceneNumberField } from "@/components/NodeUI/presets/ParallaxScene/SceneNumberField/SceneNumberField";
import { useSlideGesture } from "@/components/NodeUI/presets/ParallaxScene/useSlideGesture/useSlideGesture";
import { RatioTileGroup } from "@/components/RatioTileGroup";
import { SegmentedControl } from "@/components/SegmentedControl";

type VideoPanelProps = {
  move: SceneMove;
  onEdit: (edit: SceneEdit, options: SceneEditOptions) => void;
  onGestureEnd: () => void;
};

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-1">
      <legend className="mb-1 text-meta text-muted-foreground">{label}</legend>
      {children}
    </fieldset>
  );
}

function pick<T extends string>(
  options: readonly { value: T }[],
  value: string
): T | undefined {
  return options.find((option) => option.value === value)?.value;
}

const SHAPE_TILES = SHAPE_OPTIONS.map((option) =>
  option.value === "auto"
    ? { value: option.value, label: "auto", ariaLabel: option.label }
    : {
        value: option.value,
        label: option.label,
        ratio: PARALLAX_OUTPUT_SIZES[option.value]["720p"],
      }
);

/**
 * Shape, Resolution, Frame rate, Length, Motion (and Ease time), Plays: each
 * choice one step. A shape changes only the frame's window: every keyframe
 * and every thing keeps its place.
 */
export function VideoPanel({ move, onEdit, onGestureEnd }: VideoPanelProps) {
  const slide = useSlideGesture(onGestureEnd);
  const setMove = (next: Partial<SceneMove>) =>
    onEdit({ kind: "move", move: { ...move, ...next } }, {});

  return (
    <section aria-label="Video" className="flex flex-col gap-4">
      <h3 className="font-medium text-xs">Video</h3>
      <Field label="Shape">
        <RatioTileGroup
          items={SHAPE_TILES}
          onValueChange={(value) => {
            const aspect = pick(SHAPE_OPTIONS, value);
            if (aspect) {
              setMove({ aspect });
            }
          }}
          value={move.aspect}
        />
      </Field>
      <Field label="Resolution">
        <SegmentedControl
          items={RESOLUTION_OPTIONS}
          onValueChange={(value) => {
            const resolution = pick(RESOLUTION_OPTIONS, value);
            if (resolution) {
              setMove({ resolution });
            }
          }}
          value={move.resolution}
        />
      </Field>
      <Field label="Frame rate">
        <SegmentedControl
          items={FRAME_RATE_OPTIONS}
          onValueChange={(value) => {
            const fps = PARALLAX_FPS_OPTIONS.find(
              (option) => String(option) === value
            );
            if (fps !== undefined) {
              setMove({ fps });
            }
          }}
          value={String(move.fps)}
        />
      </Field>
      <SceneNumberField
        label="Length"
        onChange={(duration) =>
          onEdit(
            { kind: "move", move: { ...move, duration } },
            { gesture: slide.gesture("length") }
          )
        }
        onCommit={slide.end}
        range={PARALLAX_DURATION_RANGE}
        step={PARALLAX_DURATION_RANGE.step}
        unit="s"
        value={move.duration}
      />
      <Field label="Motion">
        <SegmentedControl
          items={MOTION_OPTIONS}
          onValueChange={(value) => {
            const easing = pick(MOTION_OPTIONS, value);
            if (easing) {
              setMove({ easing });
            }
          }}
          value={move.easing}
        />
      </Field>
      <AnimatePresence initial={false}>
        {move.easing === "cruise" ? (
          <ExpandBlock key="ease-time">
            <LabelledSlider
              label="Ease time"
              onChange={(ramp) =>
                onEdit(
                  { kind: "move", move: { ...move, ramp } },
                  { gesture: slide.gesture("ramp") }
                )
              }
              onCommit={slide.end}
              range={PARALLAX_RAMP_RANGE}
              readout={`${move.ramp.toFixed(1)} s`}
              value={move.ramp}
              visualScale={{ mode: "full", majorStep: 1, minorStep: 0.25 }}
            />
          </ExpandBlock>
        ) : null}
      </AnimatePresence>
      <Field label="Plays">
        <SegmentedControl
          items={PLAYS_OPTIONS}
          onValueChange={(value) => {
            const loop = pick(PLAYS_OPTIONS, value);
            if (loop) {
              setMove({ loop });
            }
          }}
          value={move.loop}
        />
      </Field>
    </section>
  );
}
