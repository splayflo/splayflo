import type Konva from "konva";
import * as React from "react";
import { Group, Image as KonvaImage, Rect, Text } from "react-konva";
import {
  FONT_FAMILY,
  PLACEHOLDER_FILL_HEX,
  PLACEHOLDER_INK_HEX,
} from "@/components/Compositor/constants";
import type {
  CompositionImageSource,
  CompositionLayer,
} from "@/components/Compositor/types";
import { layerNodeConfig } from "@/components/Compositor/utils/layerNodeConfig";
import type { NodeHandlers, StageItemRef } from "./stageTypes";
import { useAdjustedImage } from "./useAdjustedImage";

export type LayerNodeProps = {
  layer: CompositionLayer;
  source: CompositionImageSource | undefined;
  element: HTMLImageElement | undefined;
  label: string;
  previewing: boolean;
  draggable: boolean;
  /** False while this layer is being cropped. */
  shown: boolean;
  handlers: NodeHandlers;
};

export function LayerNode({
  layer,
  source,
  element,
  label,
  previewing,
  draggable,
  shown,
  handlers,
}: LayerNodeProps) {
  const imageRef = React.useRef<Konva.Image | null>(null);
  const item = React.useMemo(
    (): StageItemRef => ({ id: layer.id, kind: "layer" }),
    [layer.id]
  );
  const config = layerNodeConfig(layer, source);

  const adjusted = useAdjustedImage({
    imageRef,
    element,
    source,
    layer,
    previewing,
  });

  const nodeRef = React.useCallback(
    (node: Konva.Node | null) => handlers.onNode(layer.id, node),
    [handlers, layer.id]
  );
  const imageNodeRef = React.useCallback(
    (node: Konva.Image | null) => {
      imageRef.current = node;
      handlers.onNode(layer.id, node);
    },
    [handlers, layer.id]
  );
  const events = {
    draggable,
    visible: shown && config.visible,
    onPointerDown: (event: Konva.KonvaEventObject<PointerEvent>) =>
      handlers.onPointerDown(item, event),
    onDragStart: (event: Konva.KonvaEventObject<DragEvent>) =>
      handlers.onDragStart(item, event),
    onDragMove: (event: Konva.KonvaEventObject<DragEvent>) =>
      handlers.onDragMove(item, event),
    onDragEnd: (event: Konva.KonvaEventObject<DragEvent>) =>
      handlers.onDragEnd(item, event),
    onTransformEnd: (event: Konva.KonvaEventObject<Event>) =>
      handlers.onTransformEnd(item, event),
    onDblClick: (event: Konva.KonvaEventObject<Event>) =>
      handlers.onDblClick(item, event),
    onDblTap: (event: Konva.KonvaEventObject<Event>) =>
      handlers.onDblClick(item, event),
  };

  if (!element) {
    return (
      <Group
        offsetX={config.offsetX}
        offsetY={config.offsetY}
        opacity={config.opacity}
        ref={nodeRef}
        rotation={config.rotation}
        scaleX={config.scaleX}
        scaleY={config.scaleY}
        x={config.x}
        y={config.y}
        {...events}
      >
        <Rect
          dash={[12, 8]}
          fill={PLACEHOLDER_FILL_HEX}
          height={config.height}
          stroke={PLACEHOLDER_INK_HEX}
          strokeWidth={2}
          width={config.width}
        />
        <Text
          align="center"
          fill={PLACEHOLDER_INK_HEX}
          fontFamily={FONT_FAMILY}
          fontSize={Math.max(16, config.width / 16)}
          height={config.height}
          text={label}
          verticalAlign="middle"
          width={config.width}
        />
      </Group>
    );
  }
  return (
    <KonvaImage
      image={adjusted ?? element}
      ref={imageNodeRef}
      {...config}
      crop={adjusted ? undefined : config.crop}
      {...events}
    />
  );
}
