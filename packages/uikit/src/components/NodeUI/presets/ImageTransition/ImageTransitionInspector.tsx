import { useRef } from "react";
import { Button } from "@/components/Button";
import { Checkbox } from "@/components/Checkbox";
import { SceneNumberField } from "@/components/NodeUI/presets/ParallaxScene/SceneNumberField/SceneNumberField";
import { SegmentedControl } from "@/components/SegmentedControl";
import { IMAGE_TRANSITION_SETTINGS, IMAGE_TRANSITION_SHOT } from "./constants";
import type {
  ImageTransitionEdit,
  ImageTransitionFraming,
  ImageTransitionScene,
  ImageTransitionSegment,
  ImageTransitionSettings,
  ImageTransitionShot,
  ImageTransitionSource,
} from "./ImageTransition.types";
import { ImageTransitionCameraControls } from "./ImageTransitionCameraControls";
import { ImageTransitionEffectControls } from "./ImageTransitionEffectControls";
import { ImageTransitionParameter } from "./ImageTransitionParameter";
import { ImageTransitionPresetPicker } from "./ImageTransitionPresetPicker";
import { coverImageTransitionFraming } from "./utils/coverImageTransitionFraming";
import { imageTransitionPairKey } from "./utils/imageTransitionPairKey";
import { normalizeImageTransitionDegrees } from "./utils/normalizeImageTransitionDegrees";

export function ImageTransitionInspector({
  fits,
  scene,
  sources,
  selected,
  moment,
  panel,
  onPanel,
  onMoment,
  onChange,
  onEditImage,
  onEditConnection,
}: {
  fits: ReadonlyMap<string, { x: number; y: number }>;
  scene: ImageTransitionScene;
  sources: readonly ImageTransitionSource[];
  selected: ImageTransitionSegment | null;
  moment: "start" | "end";
  panel: "connection" | "camera";
  onPanel: (panel: "connection" | "camera") => void;
  onMoment: (moment: "start" | "end") => void;
  onEditImage: (id: string, moment: "start" | "end") => void;
  onEditConnection: (edge: "start" | "end") => void;
  onChange: (
    scene: ImageTransitionScene,
    gesture?: ImageTransitionEdit
  ) => void;
}) {
  const gesture = useRef<string | null>(null);
  const previousPresets = useRef(new Map<string, ImageTransitionSettings>());
  const previousFlow = useRef(new Map<string, number>());
  const current = useRef(scene);
  current.current = scene;
  const submit = (next: ImageTransitionScene, final = false) => {
    const id = gesture.current ?? crypto.randomUUID();
    gesture.current = final ? null : id;
    current.current = next;
    onChange(next, { id, final });
  };
  const commit = () => submit(current.current, true);
  const source = sources.find((item) => item.id === selected?.from);
  if (!(selected && source)) {
    return (
      <p className="text-meta text-muted-foreground">
        Select an image or transition to edit it.
      </p>
    );
  }
  const shot = scene.shots[source.id] ?? IMAGE_TRANSITION_SHOT;
  const frame = shot[moment];
  const key = imageTransitionPairKey(selected.from, selected.to);
  const transition = {
    ...IMAGE_TRANSITION_SETTINGS,
    ...scene.transitions[key],
  };
  const target = sources.find((item) => item.id === selected.to);
  const updateShot = (patch: Partial<ImageTransitionShot>) =>
    submit({
      ...scene,
      shots: { ...scene.shots, [source.id]: { ...shot, ...patch } },
    });
  const updateFrame = (
    id: string,
    frameKey: "start" | "end",
    patch: Partial<ImageTransitionFraming>,
    inspect: "start" | "end"
  ) => {
    const saved = current.current.shots[id] ?? IMAGE_TRANSITION_SHOT;
    const next = { ...saved[frameKey], ...patch };
    const constrained = coverImageTransitionFraming(
      next,
      fits.get(id) ?? { x: 1, y: 1 },
      1,
      0
    );
    submit({
      ...current.current,
      shots: {
        ...current.current.shots,
        [id]: {
          ...saved,
          [frameKey]: { ...next, x: constrained.x, y: constrained.y },
        },
      },
    });
    onMoment(inspect);
  };
  const updateTransition = (patch: Partial<ImageTransitionSettings>) =>
    submit({
      ...scene,
      transitions: {
        ...scene.transitions,
        [key]: { ...transition, ...patch, connection: true, style: "dive" },
      },
    });
  return (
    <div
      className="flex min-w-0 flex-col gap-5 lg:max-h-[calc(100dvh-120px)] lg:overflow-y-auto lg:pr-2"
      data-slot="image-transition-inspector"
    >
      {selected.kind === "transition" && (
        <SegmentedControl
          items={[
            { value: "connection", label: "Connection" },
            { value: "camera", label: "Image motion" },
          ]}
          onValueChange={(next) => {
            if (next === "connection" || next === "camera") {
              onPanel(next);
              if (next === "camera") {
                onMoment("end");
              }
            }
          }}
          value={panel}
        />
      )}
      {selected.kind === "image" ? (
        <>
          <div className="flex flex-col gap-3">
            <h3 className="font-medium text-sm">
              {source.name} · image motion
            </h3>
            <SceneNumberField
              label="Image duration"
              onChange={(hold) => updateShot({ hold })}
              onCommit={commit}
              range={{ min: 0.1, max: 30 }}
              step={0.1}
              unit="s"
              value={shot.hold}
            />
            <p className="text-meta text-muted-foreground">
              This image moves from Start to End. The incoming transition lands
              at Start; the next transition leaves from End.
            </p>
            <SegmentedControl
              items={[
                { value: "start", label: "Start" },
                { value: "end", label: "End" },
              ]}
              onValueChange={(next) => {
                if (next === "start" || next === "end") {
                  onMoment(next);
                }
              }}
              value={moment}
            />
            <div className="flex items-center gap-2">
              <Button
                onClick={() => {
                  const still = { ...frame, noise: 0 };
                  updateShot({
                    start: { ...still },
                    end: { ...still },
                    motion: 0,
                  });
                  commit();
                  onMoment("start");
                }}
                size="xs"
                variant="outline"
              >
                Make image still
              </Button>
              <Button
                onClick={() => {
                  updateShot({
                    start: { ...IMAGE_TRANSITION_SHOT.start },
                    end: { ...IMAGE_TRANSITION_SHOT.end },
                    motion: 0,
                  });
                  commit();
                  onMoment("start");
                }}
                size="xs"
                variant="plain"
              >
                Reset image
              </Button>
            </div>
          </div>
          <ImageTransitionCameraControls
            fit={fits.get(source.id)}
            frame={frame}
            key={`${source.id}-${moment}`}
            label={moment === "start" ? "Start" : "End"}
            onChange={(patch) => updateFrame(source.id, moment, patch, moment)}
            onCommit={() => {
              commit();
              onMoment(moment);
            }}
          />
          <div className="flex flex-col gap-2">
            <h3 className="font-medium text-sm">Camera pacing</h3>
            <SegmentedControl
              items={[
                { value: "linear", label: "Linear" },
                { value: "smooth", label: "Ease in / out" },
                { value: "punch", label: "Strong ease" },
              ]}
              onValueChange={(easing) => {
                if (
                  easing === "linear" ||
                  easing === "smooth" ||
                  easing === "punch"
                ) {
                  updateShot({ easing });
                  commit();
                }
              }}
              value={shot.easing ?? "smooth"}
            />
            <p className="text-meta text-muted-foreground">
              Applies to the whole Start → End move. Play image to review its
              timing.
            </p>
          </div>
          <section className="flex flex-col gap-3">
            <label className="flex cursor-pointer items-center gap-2 font-medium text-sm">
              <Checkbox
                aria-label="Animate texture flow"
                checked={shot.motion > 0}
                onCheckedChange={(checked) => {
                  if (checked === true) {
                    updateShot({
                      motion: previousFlow.current.get(source.id) ?? 0.008,
                    });
                  } else {
                    previousFlow.current.set(source.id, shot.motion);
                    updateShot({ motion: 0 });
                  }
                  commit();
                }}
              />{" "}
              Extra texture flow
            </label>
            <p className="text-meta text-muted-foreground">
              Optional pixel drift inside the picture. It does not pan the
              camera.
            </p>
            <ImageTransitionParameter
              compact
              help="Zero turns this additional internal pixel drift off."
              label="Flow amount"
              max={5}
              min={0}
              onChange={(motion) => updateShot({ motion: motion / 100 })}
              onCommit={commit}
              step={0.1}
              unit="%"
              value={shot.motion * 100}
            />
            <ImageTransitionParameter
              compact
              disabled={shot.motion === 0}
              help="Rotates the internal flow pattern, rather than moving the whole image in that direction."
              label="Flow orientation"
              max={360}
              min={0}
              onChange={(direction) => updateShot({ direction })}
              onCommit={commit}
              step={1}
              unit="°"
              value={normalizeImageTransitionDegrees(shot.direction)}
            />
            <div className="flex justify-between text-meta text-muted-foreground">
              <span>0°</span>
              <span>180°</span>
              <span>360° = 0°</span>
            </div>
          </section>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={
                !(scene.loop || scene.order[scene.order.indexOf(source.id) - 1])
              }
              onClick={() => onEditConnection("start")}
              size="xs"
              variant="outline"
            >
              Incoming transition
            </Button>
            <Button
              disabled={
                !(scene.loop || scene.order[scene.order.indexOf(source.id) + 1])
              }
              onClick={() => onEditConnection("end")}
              size="xs"
              variant="outline"
            >
              Outgoing transition
            </Button>
          </div>
        </>
      ) : panel === "camera" ? (
        <>
          <p className="text-meta text-muted-foreground">
            These are the same image frames used by the neighboring clips.
            Editing here also changes the image motion.
          </p>
          <SegmentedControl
            items={[
              { value: "start", label: "Departure" },
              { value: "end", label: "Arrival" },
            ]}
            onValueChange={(next) => {
              if (next === "start" || next === "end") {
                onMoment(next);
              }
            }}
            value={moment}
          />
          {[
            {
              id: source.id,
              frameKey: "end",
              inspect: "start",
              label: "Departure",
              name: source.name,
            },
            {
              id: selected.to,
              frameKey: "start",
              inspect: "end",
              label: "Arrival",
              name: target?.name ?? "Next image",
            },
          ].map(({ id, frameKey, inspect, label, name }) => {
            if (
              inspect !== moment ||
              (frameKey !== "start" && frameKey !== "end") ||
              (inspect !== "start" && inspect !== "end") ||
              (label !== "Arrival" && label !== "Departure")
            ) {
              return null;
            }
            return (
              <section
                className="flex flex-col gap-3"
                key={`${id}-${frameKey}`}
              >
                <h3 className="font-medium text-sm">
                  {name} · {label.toLowerCase()}
                </h3>
                <ImageTransitionCameraControls
                  fit={fits.get(id)}
                  frame={(scene.shots[id] ?? IMAGE_TRANSITION_SHOT)[frameKey]}
                  label={label}
                  onChange={(patch) =>
                    updateFrame(id, frameKey, patch, inspect)
                  }
                  onCommit={() => {
                    commit();
                    onMoment(inspect);
                  }}
                />
                <Button
                  onClick={() => onEditImage(id, frameKey)}
                  size="xs"
                  variant="outline"
                >
                  Edit {name} motion
                </Button>
              </section>
            );
          })}
        </>
      ) : (
        <>
          <div className="flex flex-col gap-3">
            <h3 className="font-medium text-sm">
              {source.name} → {target?.name ?? "Next image"}
            </h3>
            <ImageTransitionPresetPicker
              onChange={(settings) =>
                submit(
                  {
                    ...scene,
                    transitions: { ...scene.transitions, [key]: settings },
                  },
                  true
                )
              }
              previousValues={previousPresets.current}
              scene={scene}
              selected={selected}
            />
            <Button
              disabled={scene.order.length < (scene.loop ? 2 : 3)}
              onClick={() => {
                const copied = {
                  connection: true,
                  style: "dive",
                  depth: transition.depth,
                  focus: transition.focus,
                  arrivalScale: transition.arrivalScale,
                  arrivalAngle: transition.arrivalAngle,
                  spin: transition.spin,
                  distortion: transition.distortion,
                  shear: transition.shear,
                  angle: transition.angle,
                  glitch: transition.glitch,
                  chromatic: transition.chromatic,
                  stutter: transition.stutter,
                  impactWidth: transition.impactWidth,
                  handoff: transition.handoff,
                  softness: transition.softness,
                  easing: transition.easing,
                } satisfies Partial<ImageTransitionSettings>;
                const transitions = { ...scene.transitions };
                for (const [index, from] of scene.order.entries()) {
                  const to =
                    scene.order[index + 1] ??
                    (scene.loop ? scene.order[0] : undefined);
                  if (to) {
                    const pair = imageTransitionPairKey(from, to);
                    transitions[pair] = {
                      ...IMAGE_TRANSITION_SETTINGS,
                      ...transitions[pair],
                      ...copied,
                    };
                  }
                }
                submit({ ...scene, transitions }, true);
              }}
              size="xs"
              title="Copy effect values while preserving each pair's duration and connection points"
              variant="outline"
            >
              Apply values to every transition
            </Button>
            <SceneNumberField
              label="Transition duration"
              onChange={(duration) => updateTransition({ duration })}
              onCommit={commit}
              range={{ min: 0.1, max: 10 }}
              step={0.1}
              unit="s"
              value={transition.duration}
            />
          </div>
          <ImageTransitionEffectControls
            onChange={updateTransition}
            onCommit={commit}
            settings={transition}
          />
        </>
      )}
      <div className="flex flex-col gap-3 border-border border-t pt-4">
        <h3 className="font-medium text-sm">Output</h3>
        <SegmentedControl
          items={[
            { value: "720p", label: "720p" },
            { value: "1080p", label: "1080p" },
          ]}
          onValueChange={(resolution) => {
            if (resolution === "720p" || resolution === "1080p") {
              onChange({ ...scene, video: { ...scene.video, resolution } });
            }
          }}
          value={scene.video.resolution}
        />
        <SegmentedControl
          items={[
            { value: "30", label: "30 fps" },
            { value: "60", label: "60 fps" },
          ]}
          onValueChange={(fps) =>
            onChange({
              ...scene,
              video: { ...scene.video, fps: fps === "60" ? 60 : 30 },
            })
          }
          value={String(scene.video.fps)}
        />
      </div>
    </div>
  );
}
