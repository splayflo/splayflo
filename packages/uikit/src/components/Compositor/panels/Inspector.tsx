import type * as React from "react";
import { memo } from "react";
import { Button } from "@/components/Button";
import { EMPTY_SELECTION } from "@/components/Compositor/constants";
import type {
  CompositionAction,
  CompositionImage,
  CompositionScene,
  CompositorSelection,
} from "@/components/Compositor/types";
import { listedMarks } from "@/components/Compositor/utils/listedMarks";
import { TooltipProvider } from "@/components/Tooltip";
import { ImageInspector } from "./ImageInspector";
import { MarkInspector } from "./MarkInspector";
import { SceneInspector } from "./SceneInspector";

export type InspectorProps = {
  scene: CompositionScene;
  images: readonly CompositionImage[];
  selection: CompositorSelection;
  onAction: (action: CompositionAction) => void;
  onSelectionChange: (selection: CompositorSelection) => void;
  onCrop: (layerId: string) => void;
  /** The layer being cropped, if any. */
  cropLayerId: string | null;
  onApplyCrop: () => void;
  onCancelCrop: () => void;
  onEditText: (markId: string) => void;
  onPreviewChange: (layerId: string | null) => void;
  /** Called after a control that held focus is removed (Delete), so focus never drops to body. */
  onFocusRoot: () => void;
  readOnly: boolean;
};

export const Inspector = memo(function Inspector({
  scene,
  images,
  selection,
  onAction,
  onSelectionChange,
  onCrop,
  cropLayerId,
  onApplyCrop,
  onCancelCrop,
  onEditText,
  onPreviewChange,
  onFocusRoot,
  readOnly,
}: InspectorProps) {
  const count = selection.layerIds.length + selection.markIds.length;
  const layer =
    count === 1
      ? scene.layers.find((item) => item.id === selection.layerIds[0])
      : undefined;
  const mark =
    count === 1
      ? scene.marks.find((item) => item.id === selection.markIds[0])
      : undefined;
  let body: React.ReactNode;
  if (count > 1) {
    body = <p className="text-sm">{count} items selected</p>;
  } else if (layer) {
    body = (
      <ImageInspector
        cropping={cropLayerId === layer.id}
        frame={scene.frame}
        image={images.find((item) => item.id === layer.id)}
        key={layer.id}
        layer={layer}
        onAction={onAction}
        onApplyCrop={onApplyCrop}
        onCancelCrop={onCancelCrop}
        onCrop={() => onCrop(layer.id)}
        onPreviewChange={(previewing) =>
          onPreviewChange(previewing ? layer.id : null)
        }
        readOnly={readOnly}
      />
    );
  } else if (mark) {
    const number = listedMarks(scene).find(
      (item) => item.mark.id === mark.id
    )?.number;
    body = (
      <MarkInspector
        key={mark.id}
        mark={mark}
        number={number}
        onAction={onAction}
        onEditText={() => onEditText(mark.id)}
        readOnly={readOnly}
      />
    );
  } else {
    body = (
      <SceneInspector onAction={onAction} readOnly={readOnly} scene={scene} />
    );
  }
  return (
    <TooltipProvider>
      <aside
        aria-label="Inspector"
        className="flex min-h-0 flex-col gap-4 overflow-y-auto border-glass-inset-border border-l p-4"
      >
        {body}
        {count > 0 && cropLayerId === null ? (
          <Button
            disabled={readOnly}
            onClick={() => {
              onAction({
                type: "remove",
                layerIds: selection.layerIds,
                markIds: selection.markIds,
              });
              onSelectionChange(EMPTY_SELECTION);
              onFocusRoot();
            }}
            size="xs"
            variant="outline"
          >
            Delete
          </Button>
        ) : null}
      </aside>
    </TooltipProvider>
  );
});
