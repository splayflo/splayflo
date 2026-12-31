import {
  DEFAULT_FARTHEST,
  DEFAULT_NEAREST,
  DEFAULT_PAINTING_LENS,
  DISTANCE_RANGE,
  DISTANCE_SOURCE_LABELS,
  PAINTING_LENS_RANGE,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  SceneEdit,
  SceneEditOptions,
  SceneFrame,
  SceneMove,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { SceneNumberField } from "@/components/NodeUI/presets/ParallaxScene/SceneNumberField/SceneNumberField";
import { useSlideGesture } from "@/components/NodeUI/presets/ParallaxScene/useSlideGesture/useSlideGesture";
import { withDepthSpan } from "@/components/NodeUI/presets/ParallaxScene/utils/withDepthSpan";

type ScenePanelProps = {
  frame: SceneFrame | null;
  move: SceneMove;
  onEdit: (edit: SceneEdit, options: SceneEditOptions) => void;
  onGestureEnd: () => void;
};

/**
 * The world's settings (spec, "Full screen"): Painting lens, Nearest and
 * Farthest, then each scene layer in wire order with its distance, where
 * that distance came from, and a reset back to it.
 */
export function ScenePanel({
  frame,
  move,
  onEdit,
  onGestureEnd,
}: ScenePanelProps) {
  const slide = useSlideGesture(onGestureEnd);
  const setMove = (next: SceneMove, field: string | null) =>
    onEdit(
      { kind: "move", move: next },
      field ? { gesture: slide.gesture(`scene-${field}`) } : {}
    );
  return (
    <section aria-label="Scene" className="flex flex-col gap-2">
      <h3 className="font-medium text-xs">Scene</h3>
      <SceneNumberField
        label="Painting lens"
        onChange={(paintingLens) =>
          setMove({ ...move, paintingLens }, "painting-lens")
        }
        onCommit={slide.end}
        onReset={() =>
          setMove({ ...move, paintingLens: DEFAULT_PAINTING_LENS }, null)
        }
        range={PAINTING_LENS_RANGE}
        step={PAINTING_LENS_RANGE.step}
        unit="mm"
        value={move.paintingLens}
      />
      <SceneNumberField
        label="Nearest"
        onChange={(nearest) =>
          setMove(withDepthSpan(move, { nearest }), "nearest")
        }
        onCommit={slide.end}
        onReset={() =>
          setMove(withDepthSpan(move, { nearest: DEFAULT_NEAREST }), null)
        }
        range={DISTANCE_RANGE}
        step={0.1}
        unit="m"
        value={move.nearest}
      />
      <SceneNumberField
        label="Farthest"
        onChange={(farthest) =>
          setMove(withDepthSpan(move, { farthest }), "farthest")
        }
        onCommit={slide.end}
        onReset={() =>
          setMove(withDepthSpan(move, { farthest: DEFAULT_FARTHEST }), null)
        }
        range={DISTANCE_RANGE}
        step={0.1}
        unit="m"
        value={move.farthest}
      />
      <ol className="flex flex-col gap-2 pt-1">
        {(frame?.layers ?? []).map((layer) => (
          <li key={layer.key}>
            <fieldset className="flex min-w-0 flex-col gap-1">
              <legend className="truncate text-xs">{layer.name}</legend>
              <SceneNumberField
                label="Distance"
                onChange={(distance) =>
                  onEdit(
                    {
                      kind: "layer",
                      key: layer.key,
                      layer: { version: 1, distance },
                    },
                    { gesture: slide.gesture(`layer-${layer.key}`) }
                  )
                }
                onCommit={slide.end}
                onReset={() =>
                  onEdit(
                    {
                      kind: "layer",
                      key: layer.key,
                      layer: { version: 1, distance: null },
                    },
                    {}
                  )
                }
                range={DISTANCE_RANGE}
                step={0.1}
                unit="m"
                value={layer.distance}
              />
              <p className="text-meta text-muted-foreground">
                {DISTANCE_SOURCE_LABELS[layer.distanceSource]}
                {layer.otherShape ? " · other shape" : ""}
              </p>
            </fieldset>
          </li>
        ))}
      </ol>
    </section>
  );
}
