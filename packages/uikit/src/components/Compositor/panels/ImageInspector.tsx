import { memo } from "react";
import { Button, IconButton } from "@/components/Button";
import type {
  CompositionAction,
  CompositionImage,
  CompositionLayer,
  CompositionLayerSettings,
  FramePresetId,
} from "@/components/Compositor/types";
import { useStableCallback } from "@/components/Compositor/useStableCallback";
import { defaultLayer } from "@/components/Compositor/utils/defaultLayer";
import { fitLayer } from "@/components/Compositor/utils/fitLayer";
import { Slider } from "@/components/Slider";
import { Crop, FlipHorizontal2, FlipVertical2 } from "@/icons";
import { HoverName } from "./HoverName";
import { useGestureSender } from "./useGestureSender";

export type ImageInspectorProps = {
  layer: CompositionLayer;
  image: CompositionImage | undefined;
  frame: FramePresetId;
  onAction: (action: CompositionAction) => void;
  onCrop: () => void;
  /** True while this layer is being cropped: Apply crop and Cancel replace Crop. */
  cropping: boolean;
  onApplyCrop: () => void;
  onCancelCrop: () => void;
  onPreviewChange: (previewing: boolean) => void;
  readOnly: boolean;
};

type AdjustField = "opacity" | "brightness" | "contrast" | "saturation";

// One slider per field, and each re-renders only for its own value: a tick of
// one slider used to re-render all four and the buttons around them.
const AdjustSlider = memo(function AdjustSlider({
  label,
  field,
  value,
  min,
  disabled,
  preview,
  onSlide,
  onCommit,
}: {
  label: string;
  field: AdjustField;
  value: number;
  min: number;
  disabled: boolean;
  /** Color sliders preview at reduced resolution while they are held. */
  preview: boolean;
  onSlide: (field: AdjustField, value: number, preview: boolean) => void;
  onCommit: (preview: boolean) => void;
}) {
  return (
    <div className="flex flex-col gap-1 text-xs">
      <div className="flex justify-between">
        <span>{label}</span>
        <span className="text-muted-foreground tabular-nums">
          {Math.round(value * 100)}
        </span>
      </div>
      <Slider
        aria-label={label}
        disabled={disabled}
        formatValue={(next) => String(Math.round(next * 100))}
        max={1}
        min={min}
        onValueChange={(values) => {
          const next = values[0];
          if (next !== undefined) {
            onSlide(field, next, preview);
          }
        }}
        onValueCommit={() => onCommit(preview)}
        step={0.01}
        value={[value]}
      />
    </div>
  );
});

const FlipAndCropRow = memo(function FlipAndCropRow({
  flipX,
  flipY,
  hasSource,
  cropping,
  readOnly,
  onFlipX,
  onFlipY,
  onCrop,
  onApplyCrop,
  onCancelCrop,
}: {
  flipX: boolean;
  flipY: boolean;
  hasSource: boolean;
  cropping: boolean;
  readOnly: boolean;
  onFlipX: () => void;
  onFlipY: () => void;
  onCrop: () => void;
  onApplyCrop: () => void;
  onCancelCrop: () => void;
}) {
  return (
    <div className="flex items-center gap-1">
      <HoverName name="Flip horizontally">
        <IconButton
          aria-pressed={flipX}
          disabled={readOnly}
          icon={FlipHorizontal2}
          label="Flip horizontally"
          onClick={onFlipX}
          size="xs"
          variant={flipX ? "surface" : "plain"}
        />
      </HoverName>
      <HoverName name="Flip vertically">
        <IconButton
          aria-pressed={flipY}
          disabled={readOnly}
          icon={FlipVertical2}
          label="Flip vertically"
          onClick={onFlipY}
          size="xs"
          variant={flipY ? "surface" : "plain"}
        />
      </HoverName>
      {cropping ? (
        <>
          <Button onClick={onApplyCrop} size="xs" variant="solid">
            Apply crop
          </Button>
          <Button onClick={onCancelCrop} size="xs" variant="plain">
            Cancel
          </Button>
        </>
      ) : (
        <Button
          disabled={readOnly || !hasSource}
          leftIcon={Crop}
          onClick={onCrop}
          size="xs"
          variant="outline"
        >
          Crop
        </Button>
      )}
    </div>
  );
});

const FitRow = memo(function FitRow({
  readOnly,
  onFit,
  onFill,
  onReset,
}: {
  readOnly: boolean;
  onFit: () => void;
  onFill: () => void;
  onReset: () => void;
}) {
  return (
    <div className="flex flex-wrap gap-1">
      <Button disabled={readOnly} onClick={onFit} size="xs" variant="outline">
        Fit to frame
      </Button>
      <Button disabled={readOnly} onClick={onFill} size="xs" variant="outline">
        Fill frame
      </Button>
      <Button disabled={readOnly} onClick={onReset} size="xs" variant="plain">
        Reset
      </Button>
    </div>
  );
});

export function ImageInspector({
  layer,
  image,
  frame,
  onAction,
  onCrop,
  cropping,
  onApplyCrop,
  onCancelCrop,
  onPreviewChange,
  readOnly,
}: ImageInspectorProps) {
  const gesture = useGestureSender(onAction);
  const source = image?.source;
  const update = (patch: Partial<CompositionLayerSettings>) =>
    onAction({ type: "layer.update", id: layer.id, patch });

  // Every handler below is stable, so the memoised parts skip a render that
  // changed something else.
  const onSlide = useStableCallback(
    (field: AdjustField, value: number, preview: boolean) => {
      if (preview) {
        onPreviewChange(true);
      }
      const patch: Partial<CompositionLayerSettings> = {};
      patch[field] = value;
      gesture.change({ type: "layer.update", id: layer.id, patch });
    }
  );
  const onCommit = useStableCallback((preview: boolean) => {
    gesture.finish();
    if (preview) {
      onPreviewChange(false);
    }
  });
  const onFlipX = useStableCallback(() => update({ flipX: !layer.flipX }));
  const onFlipY = useStableCallback(() => update({ flipY: !layer.flipY }));
  const onFit = useStableCallback(() =>
    update(fitLayer(layer, source, frame, "fit"))
  );
  const onFill = useStableCallback(() =>
    update(fitLayer(layer, source, frame, "fill"))
  );
  const onReset = useStableCallback(() => {
    const { id: _id, ...settings } = defaultLayer(
      layer.id,
      image ?? { id: layer.id, label: "" },
      frame
    );
    update({ ...settings, hidden: layer.hidden });
  });
  const onCropStable = useStableCallback(onCrop);
  const onApplyCropStable = useStableCallback(onApplyCrop);
  const onCancelCropStable = useStableCallback(onCancelCrop);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="font-medium text-sm">{image?.label ?? "Missing image"}</p>
        {source ? null : (
          <p className="text-muted-foreground text-xs">
            No image yet. It shows as a placeholder.
          </p>
        )}
      </div>
      <AdjustSlider
        disabled={readOnly}
        field="opacity"
        label="Opacity"
        min={0}
        onCommit={onCommit}
        onSlide={onSlide}
        preview={false}
        value={layer.opacity}
      />
      <FlipAndCropRow
        cropping={cropping}
        flipX={layer.flipX}
        flipY={layer.flipY}
        hasSource={source !== undefined}
        onApplyCrop={onApplyCropStable}
        onCancelCrop={onCancelCropStable}
        onCrop={onCropStable}
        onFlipX={onFlipX}
        onFlipY={onFlipY}
        readOnly={readOnly}
      />
      <AdjustSlider
        disabled={readOnly}
        field="brightness"
        label="Brightness"
        min={-1}
        onCommit={onCommit}
        onSlide={onSlide}
        preview
        value={layer.brightness}
      />
      <AdjustSlider
        disabled={readOnly}
        field="contrast"
        label="Contrast"
        min={-1}
        onCommit={onCommit}
        onSlide={onSlide}
        preview
        value={layer.contrast}
      />
      <AdjustSlider
        disabled={readOnly}
        field="saturation"
        label="Saturation"
        min={-1}
        onCommit={onCommit}
        onSlide={onSlide}
        preview
        value={layer.saturation}
      />
      <FitRow
        onFill={onFill}
        onFit={onFit}
        onReset={onReset}
        readOnly={readOnly}
      />
    </div>
  );
}
