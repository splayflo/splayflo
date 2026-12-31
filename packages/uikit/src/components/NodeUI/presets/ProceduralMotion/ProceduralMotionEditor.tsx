import { AnimatePresence } from "motion/react";
import { type ReactNode, useMemo, useRef, useState } from "react";
import { Button, IconButton } from "@/components/Button";
import { Checkbox } from "@/components/Checkbox";
import { ExpandBlock } from "@/components/ExpandBlock";
import { ChoiceSelect } from "@/components/NodeUI/presets/ParallaxScene/ChoiceSelect/ChoiceSelect";
import { SceneNumberField } from "@/components/NodeUI/presets/ParallaxScene/SceneNumberField/SceneNumberField";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  DiamondPlus,
  Pause,
  Play,
  Repeat2,
  Trash2,
} from "@/icons";
import { useMotionReduced } from "@/motion";
import { cn } from "@/utils/cn";
import {
  PROCEDURAL_GENERATOR_PARAMETERS,
  PROCEDURAL_INK_PARAMETERS,
  PROCEDURAL_SURFACE_PARAMETERS,
} from "./constants";
import { EDITOR_AUDIO_RECIPES } from "./editorAudioRecipes";
import { MotionBindingControls } from "./MotionBindingControls";
import { MotionSoundtrackLane } from "./MotionSoundtrackLane";
import { MotionTimelineLane } from "./MotionTimelineLane";
import { MotionTimeRuler } from "./MotionTimeRuler";
import type { MotionAudioAccess } from "./motionAudio";
import type {
  ProceduralMotionEdit,
  ProceduralMotionGenerator,
  ProceduralMotionScene,
} from "./ProceduralMotion.types";
import { ProceduralMotionParameter } from "./ProceduralMotionParameter";
import { ProceduralMotionStage } from "./ProceduralMotionStage";
import { SandWaveControls } from "./SandWaveControls";
import type {
  MotionBinding,
  MotionCurve,
  MotionParameterId,
  MotionTrack,
} from "./timelineTypes";
import { useMotionTransport } from "./useMotionTransport";
import { animateSandShapes } from "./utils/animateSandShapes";
import { evaluatedMotionValue } from "./utils/evaluatedMotionValue";
import { getMotionTrack } from "./utils/getMotionTrack";
import { sampleMotionTrack } from "./utils/sampleMotionTrack";

export type ProceduralMotionEditorProps = {
  value: ProceduralMotionScene;
  onChange: (scene: ProceduralMotionScene, edit?: ProceduralMotionEdit) => void;
  actions?: ReactNode;
  audioAccess?: MotionAudioAccess;
};

export function ProceduralMotionEditor({
  value,
  onChange,
  actions,
  audioAccess,
}: ProceduralMotionEditorProps) {
  const timeRuler = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [portalContainer, setPortalContainer] = useState<HTMLDivElement | null>(
    null
  );
  const hasShapeKeys = Boolean(
    value.tracks?.pitchA?.keys.length || value.tracks?.pitchB?.keys.length
  );
  const [selection, setSelection] = useState<
    Record<ProceduralMotionGenerator, MotionParameterId>
  >({
    "ink-flow": "position",
    "folded-surface": "fold",
    "paper-throat": "passage",
    "resonance-plate": "modeShift",
    "copper-sand": hasShapeKeys ? "pitchA" : "lowDrive",
  });
  const [undoClear, setUndoClear] = useState<{
    previous: ProceduralMotionScene;
    cleared: string;
  } | null>(null);
  const [patternOpen, setPatternOpen] = useState(false);
  const [pins, setPins] = useState<MotionParameterId[]>([
    "yaw",
    "winding",
    "agitation",
    hasShapeKeys ? "pitchA" : "lowDrive",
    hasShapeKeys ? "pitchB" : "highDrive",
  ]);
  const reduced = useMotionReduced();
  const gesture = useRef<string | null>(null);
  const current = useRef(value);
  current.current = value;
  const publish = (next: ProceduralMotionScene, final: boolean) => {
    const id = gesture.current ?? crypto.randomUUID();
    gesture.current = final ? null : id;
    setUndoClear(null);
    current.current = next;
    onChange(next, { id, final });
  };
  const transport = useMotionTransport({
    duration: value.duration,
    soundtrack: value.soundtrack,
    audioAccess,
    ready,
    onSoundtrackChange: (soundtrack) =>
      publish({ ...current.current, soundtrack }, true),
  });
  const { time, seek } = transport;
  const submit = (next: ProceduralMotionScene, final = false) => {
    transport.pause();
    publish(next, final);
  };
  const commit = () => {
    if (gesture.current) {
      publish(current.current, true);
    }
  };
  const parameters = PROCEDURAL_GENERATOR_PARAMETERS[value.generator];
  const parameter =
    parameters.find((item) => item.key === selection[value.generator]) ??
    parameters[0];
  const select = (id: MotionParameterId) =>
    setSelection((previous) => ({ ...previous, [value.generator]: id }));
  const lanes = useMemo(
    () =>
      parameters.map((param) => ({
        param,
        track: getMotionTrack(value, param.key),
      })),
    [parameters, value]
  );
  const track = getMotionTrack(value, parameter.key);
  const keyAt = (lane: MotionTrack, at: number) =>
    lane.keys.find((key) => Math.abs(key.time - at) < 0.0001);
  const activeKey = keyAt(track, time);
  const authored = sampleMotionTrack(track, time);
  const result = evaluatedMotionValue(
    value,
    parameter.key,
    time,
    transport.audio?.features
  );

  const writeTrack = (
    id: MotionParameterId,
    next: MotionTrack,
    final = false
  ) => {
    const scene = current.current;
    submit({ ...scene, tracks: { ...scene.tracks, [id]: next } }, final);
  };
  const editBinding = (
    id: MotionParameterId,
    binding: MotionBinding | undefined,
    final: boolean
  ) => {
    // Bindings change what is heard in the picture while the soundtrack clock continues.
    const scene = current.current;
    const lane = getMotionTrack(scene, id);
    publish(
      { ...scene, tracks: { ...scene.tracks, [id]: { ...lane, binding } } },
      final
    );
  };
  const editLaneValue = (
    id: MotionParameterId,
    next: number,
    insertKey = false,
    final = false,
    live = false
  ) => {
    const scene = current.current;
    const lane = getMotionTrack(scene, id);
    const apply = (updated: MotionTrack) => {
      if (live && !lane.keys.length) {
        publish(
          { ...scene, tracks: { ...scene.tracks, [id]: updated } },
          final
        );
      } else {
        writeTrack(id, updated, final || insertKey);
      }
    };
    if (lane.keys.length === 0 && !insertKey) {
      apply({ ...lane, value: next });
      return;
    }
    const existing = keyAt(lane, time);
    const keys = existing
      ? lane.keys.map((key) =>
          key === existing ? { ...key, value: next } : key
        )
      : lane.keys
          .concat({ time, value: next, curve: "smooth" })
          .sort((a, b) => a.time - b.time);
    apply({ ...lane, keys });
  };
  const editValue = (next: number, insertKey = false) =>
    editLaneValue(parameter.key, next, insertKey);
  const clearKeys = (ids: MotionParameterId[]) => {
    const previous = current.current;
    const tracks = { ...previous.tracks };
    for (const id of ids) {
      const old = getMotionTrack(previous, id);
      if (old.keys.length) {
        tracks[id] = { ...old, value: sampleMotionTrack(old, time), keys: [] };
      }
    }
    const next = { ...previous, tracks };
    submit(next, true);
    setUndoClear({ previous, cleared: JSON.stringify(next) });
  };
  const keyCount = lanes.reduce((sum, lane) => sum + lane.track.keys.length, 0);
  const isSand = value.generator === "copper-sand";
  const isWaveStrength =
    isSand && (parameter.key === "lowDrive" || parameter.key === "highDrive");
  const moveKey = (
    id: MotionParameterId,
    from: number,
    to: number,
    final: boolean
  ) => {
    const lane = getMotionTrack(current.current, id);
    const existing = keyAt(lane, from);
    const destination = Math.max(0, Math.min(value.duration, to));
    if (
      !existing ||
      lane.keys.some(
        (key) => key !== existing && Math.abs(key.time - destination) < 0.0001
      )
    ) {
      return from;
    }
    const keys = lane.keys
      .map((key) => (key === existing ? { ...key, time: destination } : key))
      .sort((a, b) => a.time - b.time);
    writeTrack(id, { ...lane, keys }, final);
    seek(destination);
    return destination;
  };
  const changeDuration = (duration: number) => {
    // Absolute seconds survive trimming, including legacy lanes in the other generator.
    const scene = current.current;
    const tracks = { ...scene.tracks };
    for (const item of new Set([
      ...PROCEDURAL_INK_PARAMETERS,
      ...PROCEDURAL_SURFACE_PARAMETERS,
      ...parameters,
    ])) {
      tracks[item.key] = getMotionTrack(scene, item.key);
    }
    submit({ ...scene, duration, tracks });
  };
  const count = track.keys.length;
  const curves: { value: MotionCurve; label: string }[] = [
    { value: "smooth", label: "Smooth" },
    { value: "linear", label: "Linear" },
    { value: "hold", label: "Hold" },
  ];
  if (activeKey?.curve === "legacy-cosine") {
    curves.push({ value: "legacy-cosine", label: "Original ease" });
  }
  const hasNext =
    activeKey && track.keys.some((key) => key.time > activeKey.time);
  return (
    <div
      className="mx-auto flex w-full min-w-0 max-w-[1680px] flex-col gap-3 p-3 text-foreground sm:p-5"
      data-slot="procedural-motion-editor"
      ref={setPortalContainer}
    >
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <h2 className="font-medium text-base tracking-tight">
            Procedural Motion
          </h2>
          <div className="min-w-40">
            <ChoiceSelect<ProceduralMotionGenerator>
              label="Generator"
              onChange={(generator) => {
                const scene = current.current;
                if (
                  generator === "paper-throat" ||
                  generator === "resonance-plate" ||
                  generator === "copper-sand"
                ) {
                  const tracks = { ...scene.tracks };
                  for (const param of PROCEDURAL_GENERATOR_PARAMETERS[
                    generator
                  ]) {
                    tracks[param.key] ??= getMotionTrack(scene, param.key);
                  }
                  submit({ ...scene, generator, tracks }, true);
                } else {
                  submit({ ...scene, generator }, true);
                }
              }}
              options={[
                { value: "ink-flow", label: "Ink Flow" },
                { value: "folded-surface", label: "Folded Surface" },
                { value: "paper-throat", label: "Paper Throat" },
                { value: "resonance-plate", label: "Resonance Plate" },
                { value: "copper-sand", label: "Copper Sand" },
              ]}
              portalContainer={portalContainer}
              value={value.generator}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      </header>
      {isSand && (
        <SandWaveControls
          features={transport.audio?.features}
          onAnimateShapes={() => {
            const next = animateSandShapes(current.current);
            if (next === current.current) {
              transport.pause();
              timeRuler.current?.focus();
            } else {
              submit(next, true);
            }
            select("pitchA");
            setPins((previous) => [
              ...new Set<MotionParameterId>([...previous, "pitchA", "pitchB"]),
            ]);
          }}
          onCommit={commit}
          onInput={(id, binding) => editBinding(id, binding, true)}
          onValue={(id, next, final) => {
            select(id);
            editLaneValue(id, next, false, final, true);
          }}
          portalContainer={portalContainer}
          scene={value}
          time={time}
        />
      )}
      <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
        <ProceduralMotionStage
          features={transport.audio?.features}
          onCommit={commit}
          onFraming={(framing, final) =>
            submit({ ...current.current, framing }, final)
          }
          onReady={setReady}
          portalContainer={portalContainer}
          scene={value}
          time={time}
        />
        <aside
          aria-label="Parameter inspector"
          className="flex min-w-0 flex-col gap-3 rounded-box border border-border px-4 py-3 lg:max-h-[clamp(335px,49dvh,615px)] lg:overflow-y-auto"
        >
          <ChoiceSelect<MotionParameterId>
            label="Edit parameter"
            onChange={select}
            options={lanes.map(({ param, track: lane }) => ({
              value: param.key,
              label: `${param.label}${lane.keys.length ? ` · ${lane.keys.length} keys` : ""}`,
            }))}
            portalContainer={portalContainer}
            value={parameter.key}
          />
          <div className="flex flex-col gap-2">
            <ProceduralMotionParameter
              label="Authored value"
              max={parameter.max}
              min={parameter.min}
              onChange={(next) => editValue(next / parameter.scale)}
              onCommit={commit}
              step={parameter.step}
              unit={parameter.unit}
              value={authored * parameter.scale}
            />
            <div className="flex items-center justify-between gap-2 text-meta text-muted-foreground">
              <span>
                {activeKey
                  ? `Key ${track.keys.indexOf(activeKey) + 1} of ${count}`
                  : count
                    ? "Editing here adds a key"
                    : "Constant across clip"}
              </span>
              <span>
                Result{" "}
                <output
                  aria-label="Evaluated value"
                  className="font-mono text-foreground tabular-nums"
                >
                  {Number((result * parameter.scale).toFixed(2))}
                  {parameter.unit}
                </output>
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              aria-label={`Add ${parameter.label} key at playhead`}
              disabled={Boolean(activeKey)}
              onClick={() => editValue(authored, true)}
              size="xs"
              variant="outline"
            >
              <DiamondPlus aria-hidden className="size-3.5" />
              Add key
            </Button>
            <Button
              aria-label={`Delete ${parameter.label} key`}
              disabled={!activeKey}
              onClick={() => {
                if (activeKey) {
                  writeTrack(
                    parameter.key,
                    {
                      ...track,
                      value: activeKey.value,
                      keys: track.keys.filter((key) => key !== activeKey),
                    },
                    true
                  );
                }
              }}
              size="xs"
              variant="plain"
            >
              <Trash2 aria-hidden className="size-3.5" />
              Delete
            </Button>
            <Button
              aria-label={`Clear ${parameter.label} keyframes`}
              disabled={!count}
              onClick={() => clearKeys([parameter.key])}
              size="xs"
              variant="plain"
            >
              Clear lane
            </Button>
          </div>
          <div className="grid grid-cols-2 items-end gap-2">
            <div className="flex flex-col gap-1">
              <span className="text-meta text-muted-foreground">Key time</span>
              <SceneNumberField
                className="[&>input]:w-full [&>label]:sr-only"
                disabled={!activeKey}
                label="Key time"
                onChange={(next) => {
                  if (activeKey) {
                    moveKey(parameter.key, activeKey.time, next, false);
                  }
                }}
                onCommit={commit}
                range={{ min: 0, max: value.duration }}
                step={0.001}
                unit="s"
                value={activeKey?.time ?? time}
              />
            </div>
            <ChoiceSelect<MotionCurve>
              disabled={!hasNext}
              label="Outgoing curve"
              onChange={(curve) => {
                if (activeKey) {
                  writeTrack(
                    parameter.key,
                    {
                      ...track,
                      keys: track.keys.map((key) =>
                        key === activeKey ? { ...key, curve } : key
                      ),
                    },
                    true
                  );
                }
              }}
              options={curves}
              portalContainer={portalContainer}
              value={activeKey?.curve ?? "smooth"}
            />
          </div>
          {!isWaveStrength && (
            <MotionBindingControls
              binding={track.binding}
              onChange={(binding, final) =>
                editBinding(parameter.key, binding, final)
              }
              onCommit={commit}
              portalContainer={portalContainer}
            />
          )}
          {(value.generator === "ink-flow" ||
            value.generator === "folded-surface") && (
            <section
              aria-label="Whole-clip settings"
              className="border-border border-t pt-3"
            >
              <Button
                aria-expanded={patternOpen}
                className="w-full justify-between px-0"
                onClick={() => setPatternOpen((open) => !open)}
                rightIcon={patternOpen ? ChevronDown : ChevronRight}
                size="xs"
                variant="plain"
              >
                Whole-clip pattern settings
              </Button>
              <AnimatePresence initial={false} mode="wait">
                {patternOpen && (
                  <ExpandBlock
                    className="flex flex-col gap-3 pt-2"
                    key={value.generator}
                    reveal="whole"
                  >
                    {value.generator === "ink-flow" ? (
                      <SceneNumberField
                        label="Pattern seed"
                        onChange={(seed) =>
                          submit({
                            ...value,
                            ink: { ...value.ink, seed: Math.round(seed) },
                          })
                        }
                        onCommit={commit}
                        range={{ min: 0, max: 9999 }}
                        step={1}
                        unit=""
                        value={value.ink.seed}
                      />
                    ) : (
                      <>
                        <ProceduralMotionParameter
                          label="Stripe count"
                          max={120}
                          min={16}
                          onChange={(stripes) =>
                            submit({
                              ...value,
                              surface: {
                                ...value.surface,
                                stripes: Math.round(stripes),
                              },
                            })
                          }
                          onCommit={commit}
                          step={1}
                          unit=""
                          value={value.surface.stripes}
                        />
                        <ProceduralMotionParameter
                          label="Red band position"
                          max={100}
                          min={0}
                          onChange={(redBand) =>
                            submit({
                              ...value,
                              surface: {
                                ...value.surface,
                                redBand: redBand / 100,
                              },
                            })
                          }
                          onCommit={commit}
                          step={1}
                          unit="%"
                          value={value.surface.redBand * 100}
                        />
                      </>
                    )}
                  </ExpandBlock>
                )}
              </AnimatePresence>
            </section>
          )}
        </aside>
      </div>
      <section
        aria-label="Motion timeline"
        className="flex min-w-0 flex-col gap-2 rounded-box border border-border px-3 py-3 sm:px-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-medium text-sm">Timeline</h3>
            <span className="text-meta text-muted-foreground">
              {keyCount} {keyCount === 1 ? "keyframe" : "keyframes"}
            </span>
            <Button
              disabled={keyCount === 0}
              onClick={() => clearKeys(lanes.map(({ param }) => param.key))}
              size="xs"
              variant="plain"
            >
              Clear all keyframes
            </Button>
            <Button
              disabled={
                !undoClear || undoClear.cleared !== JSON.stringify(value)
              }
              onClick={() => {
                if (undoClear) {
                  submit(undoClear.previous, true);
                }
              }}
              size="xs"
              variant="outline"
            >
              Undo clear
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <Button
              aria-label={
                transport.playing
                  ? "Pause procedural preview"
                  : "Play procedural preview"
              }
              className="min-w-20"
              disabled={!transport.canPlay}
              onClick={transport.togglePlay}
              size="xs"
              variant="outline"
            >
              {transport.playing ? (
                <Pause aria-hidden className="size-3.5" />
              ) : (
                <Play aria-hidden className="size-3.5" />
              )}
              {transport.playing ? "Pause" : "Play"}
            </Button>
            <IconButton
              disabled={time <= 0}
              icon={ChevronLeft}
              label="Previous frame"
              onClick={() =>
                seek(Math.max(0, (Math.ceil(time * 30 - 0.000_001) - 1) / 30))
              }
              size="xs"
              title="Previous frame"
              variant="plain"
            />
            <IconButton
              disabled={time >= value.duration}
              icon={ChevronRight}
              label="Next frame"
              onClick={() =>
                seek(
                  Math.min(
                    value.duration,
                    (Math.floor(time * 30 + 0.000_001) + 1) / 30
                  )
                )
              }
              size="xs"
              title="Next frame"
              variant="plain"
            />
            <SceneNumberField
              className="[&>label]:sr-only"
              label="Playhead time"
              onChange={seek}
              onCommit={() => undefined}
              range={{ min: 0, max: value.duration }}
              step={0.001}
              unit="s"
              value={time}
            />
            <IconButton
              aria-pressed={transport.repeat}
              className={cn(transport.repeat && "text-primary")}
              icon={Repeat2}
              label="Repeat preview"
              onClick={() => transport.setRepeat(!transport.repeat)}
              size="xs"
              title="Repeat preview"
              variant={transport.repeat ? "subtle" : "plain"}
            />
          </div>
          <SceneNumberField
            label="Duration"
            onChange={changeDuration}
            onCommit={commit}
            range={{ min: 1, max: 30 }}
            step={0.1}
            unit="s"
            value={value.duration}
          />
        </div>
        <AnimatePresence initial={false}>
          {reduced && (
            <ExpandBlock key="reduced">
              <p className="text-meta text-muted-foreground">
                Reduced motion is on. Scrub to inspect individual frames.
              </p>
            </ExpandBlock>
          )}
        </AnimatePresence>
        <div className="min-w-0">
          <MotionTimeRuler
            duration={value.duration}
            onSeek={seek}
            ref={timeRuler}
            time={time}
          />
          <AnimatePresence initial={false}>
            {lanes
              .filter(
                ({ param }) =>
                  param.key === parameter.key || pins.includes(param.key)
              )
              .map(({ param, track: lane }) => (
                <ExpandBlock key={param.key}>
                  <MotionTimelineLane
                    duration={value.duration}
                    label={param.label}
                    onCommit={commit}
                    onMove={(from, to, final) =>
                      moveKey(param.key, from, to, final)
                    }
                    onPin={() =>
                      setPins((previous) =>
                        previous.includes(param.key)
                          ? previous.filter((key) => key !== param.key)
                          : [...previous, param.key]
                      )
                    }
                    onSeek={seek}
                    onSelect={() => select(param.key)}
                    pinned={pins.includes(param.key)}
                    selected={param.key === parameter.key}
                    time={time}
                    track={lane}
                  />
                </ExpandBlock>
              ))}
          </AnimatePresence>
          <MotionSoundtrackLane
            duration={value.duration}
            soundtrack={value.soundtrack}
            transport={transport}
          />
        </div>
        {!isSand && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-border border-t pt-2">
            <span className="text-meta text-muted-foreground">
              Sound mappings
            </span>
            {EDITOR_AUDIO_RECIPES[value.generator].map((recipe) => {
              const lane = getMotionTrack(value, recipe.key);
              const binding = lane.binding ?? recipe.binding;
              const label = `${binding.source === "low" ? "Low" : "High"} → ${recipe.label}`;
              return (
                <label
                  className="flex cursor-pointer items-center gap-1.5 text-meta"
                  key={recipe.key}
                >
                  <Checkbox
                    aria-label={label}
                    checked={lane.binding?.enabled ?? false}
                    onCheckedChange={(checked) => {
                      select(recipe.key);
                      editBinding(
                        recipe.key,
                        { ...binding, enabled: checked === true },
                        true
                      );
                    }}
                  />
                  {label}
                </label>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
