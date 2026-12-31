import { COMPOSITION_LIMITS } from "@/components/Compositor/constants";
import type {
  CompositionAction,
  CompositionScene,
} from "@/components/Compositor/types";
import { compositionDirections } from "@/components/Compositor/utils/compositionDirections";
import { Textarea } from "@/components/Textarea";
import { useGestureSender } from "./useGestureSender";

export type SceneInspectorProps = {
  scene: CompositionScene;
  onAction: (action: CompositionAction) => void;
  readOnly: boolean;
};

export function SceneInspector({
  scene,
  onAction,
  readOnly,
}: SceneInspectorProps) {
  const gesture = useGestureSender(onAction);
  const directions = compositionDirections(scene);
  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-xs">
        <span>Scene note</span>
        <Textarea
          aria-label="Scene note"
          className="field-sizing-content"
          maxLength={COMPOSITION_LIMITS.textLength}
          onBlur={() => gesture.finish()}
          onChange={(event) =>
            gesture.change({
              type: "scene.update",
              patch: { sceneNote: event.target.value },
            })
          }
          placeholder="keep the lighting warm"
          readOnly={readOnly}
          rows={4}
          value={scene.sceneNote}
        />
      </label>
      <div className="flex flex-col gap-1 text-xs">
        <span>Directions</span>
        <pre
          className="select-text whitespace-pre-wrap rounded-md bg-muted/50 p-2 font-mono text-xs"
          data-testid="directions-preview"
        >
          {directions ??
            "No directions yet. Add a note to a mark or the scene."}
        </pre>
      </div>
    </div>
  );
}
