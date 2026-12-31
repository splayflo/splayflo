import { Button } from "@/components/Button";
import { Node } from "@/components/NodeUI/Node";
import {
  MOMENT_LABELS,
  POSITION_LIMIT,
  SCENE_MOMENTS,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  FrameObject,
  SceneEdit,
  SceneEditOptions,
  SceneFrame,
  SceneMove,
  SceneObjectSettings,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { SceneNumberField } from "@/components/NodeUI/presets/ParallaxScene/SceneNumberField/SceneNumberField";
import { useSlideGesture } from "@/components/NodeUI/presets/ParallaxScene/useSlideGesture/useSlideGesture";
import { defaultObject } from "@/components/NodeUI/presets/ParallaxScene/utils/defaultObject";
import { placeAt } from "@/components/NodeUI/presets/ParallaxScene/utils/placeAt";
import { recordOf } from "@/components/NodeUI/presets/ParallaxScene/utils/recordOf";
import { withPlace } from "@/components/NodeUI/presets/ParallaxScene/utils/withPlace";
import { cn } from "@/utils/cn";

const POSITION_RANGE = { min: -POSITION_LIMIT, max: POSITION_LIMIT };
const AXES = [
  { field: "x", label: "Across" },
  { field: "y", label: "Up" },
  { field: "z", label: "Distance" },
] satisfies readonly { field: "x" | "y" | "z"; label: string }[];

type ObjectsPanelProps = {
  frame: SceneFrame | null;
  move: SceneMove;
  selected: string | null;
  onSelect: (key: string) => void;
  onEdit: (edit: SceneEdit, options: SceneEditOptions) => void;
  onGestureEnd: () => void;
};

/**
 * Each moving thing's place at Start and End (across, up, distance, in
 * meters from home) and its size, each with a reset to its default
 * (spec, "Full screen"). Pressing a thing's name selects it. An edit writes
 * the thing's whole settings, so its other values stay where they are.
 */
export function ObjectsPanel({
  frame,
  move,
  selected,
  onSelect,
  onEdit,
  onGestureEnd,
}: ObjectsPanelProps) {
  const slide = useSlideGesture(onGestureEnd);
  const write = (
    thing: FrameObject,
    record: Omit<SceneObjectSettings, "version">,
    field: string | null
  ) =>
    onEdit(
      { kind: "object", key: thing.key, object: { version: 1, ...record } },
      field ? { gesture: slide.gesture(`object-${thing.key}-${field}`) } : {}
    );

  return (
    <section aria-label="Moving things" className="flex flex-col gap-2">
      <h3 className="font-medium text-xs">Moving things</h3>
      <ul className="flex flex-col gap-3">
        {(frame?.objects ?? []).map((thing, ordinal) => {
          const record = recordOf(thing);
          const fallback = frame
            ? defaultObject({
                visible: thing.visible,
                view: frame.view,
                nearest: move.nearest,
                farthest: move.farthest,
                ordinal,
              })
            : null;
          const lit = thing.key === selected;
          return (
            <li key={thing.key}>
              <fieldset
                aria-label={thing.name}
                className={cn(
                  "flex min-w-0 flex-col gap-2 rounded-field",
                  lit && "bg-glass-inset-bg"
                )}
              >
                <legend className="flex w-full items-center justify-between gap-2">
                  <Node.Action
                    aria-pressed={lit}
                    className="min-w-0 justify-start"
                    onClick={() => onSelect(thing.key)}
                    shape="text"
                  >
                    <span className="truncate">{thing.name}</span>
                  </Node.Action>
                  <Button
                    onClick={() =>
                      write(thing, { ...record, size: null }, null)
                    }
                    size="xs"
                    variant="ghost"
                  >
                    Reset size
                  </Button>
                </legend>
                {SCENE_MOMENTS.map((at) => {
                  const place = placeAt(record, at);
                  return (
                    <fieldset className="flex flex-col gap-1 pl-2" key={at}>
                      <legend className="text-meta text-muted-foreground">
                        {MOMENT_LABELS[at]}
                      </legend>
                      {AXES.map(({ field, label }) => (
                        <SceneNumberField
                          key={field}
                          label={label}
                          onChange={(meters) =>
                            write(
                              thing,
                              withPlace(record, at, {
                                ...place,
                                [field]: meters,
                              }),
                              `${at}-${field}`
                            )
                          }
                          onCommit={slide.end}
                          onReset={
                            fallback
                              ? () =>
                                  write(
                                    thing,
                                    withPlace(record, at, {
                                      ...place,
                                      [field]: fallback.place[field],
                                    }),
                                    null
                                  )
                              : undefined
                          }
                          range={POSITION_RANGE}
                          step={0.1}
                          unit="m"
                          value={place[field]}
                        />
                      ))}
                    </fieldset>
                  );
                })}
              </fieldset>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
