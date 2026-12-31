import type Konva from "konva";
import * as React from "react";
import { Group, Image as KonvaImage, Rect, Transformer } from "react-konva";
import { CROP_DIM_OPACITY } from "@/components/Compositor/constants";
import type {
  CompositionImageSource,
  CompositionLayer,
  CropRect,
  CropSpace,
} from "@/components/Compositor/types";
import { clampCrop } from "@/components/Compositor/utils/clampCrop";
import { cropMoveBound } from "@/components/Compositor/utils/cropMoveBound";
import { cropResizeBound } from "@/components/Compositor/utils/cropResizeBound";

export type CropOverlayProps = {
  layer: CompositionLayer;
  source: CompositionImageSource;
  element: HTMLImageElement;
  draft: CropRect;
  onDraftChange: (draft: CropRect) => void;
};

/**
 * The whole source, dimmed, in the layer's own position, scale, rotation and
 * flips — group units are source pixels — with the crop box on top.
 */
export function CropOverlay({
  layer,
  source,
  element,
  draft,
  onDraftChange,
}: CropOverlayProps) {
  const boxRef = React.useRef<Konva.Rect | null>(null);
  const transformerRef = React.useRef<Konva.Transformer | null>(null);
  // The overlay group carries the layer's position, scale, rotation and flips
  // on top of the stage's view; Konva's bounds work in absolute pixels.
  // getAbsoluteTransform hands back Konva's cached transform, so it is copied
  // before it is inverted.
  const spaceNow = (): CropSpace | undefined => {
    const group = boxRef.current?.getParent();
    if (!group) {
      return undefined;
    }
    const absolute = group.getAbsoluteTransform().copy();
    const inverse = absolute.copy().invert();
    return {
      source,
      toLocal: (point) => inverse.point(point),
      toAbsolute: (point) => absolute.point(point),
    };
  };
  React.useEffect(() => {
    const box = boxRef.current;
    const transformer = transformerRef.current;
    if (box && transformer) {
      transformer.nodes([box]);
      transformer.getLayer()?.batchDraw();
    }
  }, []);

  const scale = layer.width / (source.width * layer.crop.width);
  const box = {
    x: draft.x * source.width,
    y: draft.y * source.height,
    width: draft.width * source.width,
    height: draft.height * source.height,
  };
  const commit = () => {
    const node = boxRef.current;
    if (!node) {
      return;
    }
    const next = clampCrop({
      x: node.x() / source.width,
      y: node.y() / source.height,
      width: (node.width() * Math.abs(node.scaleX())) / source.width,
      height: (node.height() * Math.abs(node.scaleY())) / source.height,
    });
    node.setAttrs({
      x: next.x * source.width,
      y: next.y * source.height,
      width: next.width * source.width,
      height: next.height * source.height,
      scaleX: 1,
      scaleY: 1,
    });
    onDraftChange(next);
  };

  return (
    <>
      <Group
        offsetX={source.width * (layer.crop.x + layer.crop.width / 2)}
        offsetY={source.height * (layer.crop.y + layer.crop.height / 2)}
        rotation={layer.rotation}
        scaleX={(layer.flipX ? -1 : 1) * scale}
        scaleY={(layer.flipY ? -1 : 1) * scale}
        x={layer.x}
        y={layer.y}
      >
        <KonvaImage
          height={source.height}
          image={element}
          listening={false}
          opacity={CROP_DIM_OPACITY}
          width={source.width}
        />
        <KonvaImage {...box} crop={box} image={element} listening={false} />
        <Rect
          {...box}
          dragBoundFunc={(position) => {
            const node = boxRef.current;
            const space = spaceNow();
            return node && space
              ? cropMoveBound(
                  position,
                  {
                    width: node.width() * Math.abs(node.scaleX()),
                    height: node.height() * Math.abs(node.scaleY()),
                  },
                  space
                )
              : position;
          }}
          draggable
          onDragEnd={commit}
          onTransformEnd={commit}
          ref={boxRef}
          stroke="#ffffff"
          strokeScaleEnabled={false}
          strokeWidth={2}
        />
      </Group>
      <Transformer
        boundBoxFunc={(oldBox, newBox) => {
          const space = spaceNow();
          return space ? cropResizeBound(oldBox, newBox, space) : newBox;
        }}
        flipEnabled={false}
        ignoreStroke
        keepRatio={false}
        ref={transformerRef}
        rotateEnabled={false}
      />
    </>
  );
}
