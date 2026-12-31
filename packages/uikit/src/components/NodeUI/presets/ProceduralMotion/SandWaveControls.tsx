import { Button } from "@/components/Button";
import { ChoiceSelect } from "@/components/NodeUI/presets/ParallaxScene/ChoiceSelect/ChoiceSelect";
import { SceneNumberField } from "@/components/NodeUI/presets/ParallaxScene/SceneNumberField/SceneNumberField";
import type { MotionAudioFeatures } from "./motionAudio";
import type { ProceduralMotionScene } from "./ProceduralMotion.types";
import { SAND_RESONANCES, sandModeAt } from "./sandResonances";
import type { MotionBinding, MotionParameterId } from "./timelineTypes";
import { evaluatedMotionValue } from "./utils/evaluatedMotionValue";
import { getMotionTrack } from "./utils/getMotionTrack";
import { sampleMotionTrack } from "./utils/sampleMotionTrack";

const notes = SAND_RESONANCES.map(({ hz }) => ({
  value: String(hz),
  label: `${hz} Hz note`,
}));
const patterns = SAND_RESONANCES.map(({ hz, shape }) => ({
  value: String(hz),
  label: shape,
}));
const inputs = [
  { value: "manual", label: "Manual force" },
  ...notes,
  { value: "pitch", label: "Match plate pitch" },
  { value: "low", label: "Bass band" },
  { value: "high", label: "Treble band" },
];
const waves = [
  { name: "A", level: "lowDrive", pitch: "pitchA" },
  { name: "B", level: "highDrive", pitch: "pitchB" },
] satisfies {
  name: string;
  level: "lowDrive" | "highDrive";
  pitch: "pitchA" | "pitchB";
}[];

type Props = {
  scene: ProceduralMotionScene;
  time: number;
  features?: MotionAudioFeatures;
  portalContainer: HTMLElement | null;
  onValue: (id: MotionParameterId, value: number, final: boolean) => void;
  onInput: (id: MotionParameterId, binding: MotionBinding | undefined) => void;
  onAnimateShapes: () => void;
  onCommit: () => void;
};

export function SandWaveControls({
  scene,
  time,
  features,
  portalContainer,
  onValue,
  onInput,
  onCommit,
  onAnimateShapes,
}: Props) {
  const sequenced = Boolean(
    scene.tracks?.pitchA?.keys.length && scene.tracks?.pitchB?.keys.length
  );
  return (
    <section
      aria-label="Sand waves"
      className="grid min-w-0 gap-2 lg:grid-cols-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 lg:col-span-2">
        <p className="text-meta text-muted-foreground">
          {sequenced
            ? "Move the playhead and choose a sand shape to set a key. Drag its diamond on the timeline to change when it arrives."
            : "Each wave listens to the song and pushes the same grains into its chosen shape. Set one strength to 0% to see the other on its own."}
        </p>
        <Button
          className="w-32 shrink-0"
          onClick={onAnimateShapes}
          size="xs"
          variant="outline"
        >
          {sequenced ? "Edit shape keys" : "Animate shapes"}
        </Button>
      </div>
      {waves.map(({ name, level, pitch }) => {
        const lane = getMotionTrack(scene, level);
        const binding = lane.binding;
        const hz = sampleMotionTrack(getMotionTrack(scene, pitch), time);
        const shape = patterns.find((pattern) => pattern.value === String(hz));
        const mode = sandModeAt(hz);
        const strength = sampleMotionTrack(lane, time);
        const force = evaluatedMotionValue(scene, level, time, features);
        const label = `Wave ${name}`;
        const input = binding?.enabled
          ? String(binding.listenHz ?? binding.source)
          : "manual";
        const legacy = binding?.enabled && !binding.follow;
        return (
          <fieldset
            aria-label={label}
            className="min-w-0 rounded-box border border-border px-3 pb-2"
            key={name}
          >
            <legend className="px-1 font-medium text-sm">{label}</legend>
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)_minmax(5.25rem,.55fr)] items-end gap-2">
              <ChoiceSelect
                label="Listen for"
                onChange={(source) => {
                  if (source === "legacy") {
                    return;
                  }
                  if (source === "manual") {
                    onInput(level, undefined);
                    return;
                  }
                  const band =
                    source === "low" || source === "high" ? source : "pitch";
                  const note = SAND_RESONANCES.find(
                    (mode) => String(mode.hz) === source
                  );
                  onInput(level, {
                    source: band,
                    amount: 1,
                    response: "quick",
                    enabled: true,
                    follow: true,
                    ...(note && { listenHz: note.hz }),
                  });
                }}
                options={
                  legacy
                    ? [
                        { value: "legacy", label: "Saved additive mix" },
                        ...inputs,
                      ]
                    : inputs
                }
                portalContainer={portalContainer}
                value={legacy ? "legacy" : input}
              />
              <ChoiceSelect
                label="Sand shape"
                onChange={(v) => {
                  if (v !== "blend") {
                    onValue(pitch, Number(v), true);
                  }
                }}
                options={
                  shape
                    ? patterns
                    : [
                        ...patterns,
                        {
                          value: "blend",
                          label: `${SAND_RESONANCES[mode.left].shape} / ${SAND_RESONANCES[mode.right].shape}`,
                        },
                      ]
                }
                portalContainer={portalContainer}
                value={shape?.value ?? "blend"}
              />
              <SceneNumberField
                className="grid grid-cols-[auto_1fr] gap-y-1 [&_label]:col-span-2"
                label="Strength"
                onChange={(v) => onValue(level, v / 100, false)}
                onCommit={onCommit}
                range={{ min: 0, max: 100 }}
                step={1}
                unit="%"
                value={Math.round(strength * 100)}
              />
            </div>
            <div className="mt-2 flex items-center gap-2 text-meta text-muted-foreground">
              <span>Force now</span>
              <meter
                aria-label={`${label} drive`}
                className="h-2 min-w-0 flex-1 accent-primary"
                max={1}
                min={0}
                value={force}
              />
              <output className="w-9 text-right font-mono tabular-nums">
                {Math.round(force * 100)}%
              </output>
            </div>
          </fieldset>
        );
      })}
    </section>
  );
}
