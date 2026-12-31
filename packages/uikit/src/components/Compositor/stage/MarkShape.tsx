import type Konva from "konva";
import * as React from "react";
import { Arrow, Ellipse, Line, Rect, Text } from "react-konva";
import type { MarkNodeConfig } from "@/components/Compositor/utils/markNodeConfig";
import type { NodeHandlers, StageItemKind, StageItemRef } from "./stageTypes";

export type MarkShapeProps = {
  id: string;
  kind: StageItemKind;
  node: MarkNodeConfig;
  draggable: boolean;
  /** False for the drawing preview and while a text mark is being edited. */
  listening: boolean;
  shown: boolean;
  handlers?: NodeHandlers;
};

export function MarkShape({
  id,
  kind,
  node,
  draggable,
  listening,
  shown,
  handlers,
}: MarkShapeProps) {
  const item = React.useMemo((): StageItemRef => ({ id, kind }), [id, kind]);
  const ref = React.useCallback(
    (konvaNode: Konva.Node | null) => handlers?.onNode(id, konvaNode),
    [handlers, id]
  );
  const shared = {
    ref,
    draggable,
    listening,
    onPointerDown: (event: Konva.KonvaEventObject<PointerEvent>) =>
      handlers?.onPointerDown(item, event),
    onDragStart: (event: Konva.KonvaEventObject<DragEvent>) =>
      handlers?.onDragStart(item, event),
    onDragMove: (event: Konva.KonvaEventObject<DragEvent>) =>
      handlers?.onDragMove(item, event),
    onDragEnd: (event: Konva.KonvaEventObject<DragEvent>) =>
      handlers?.onDragEnd(item, event),
    onTransformEnd: (event: Konva.KonvaEventObject<Event>) =>
      handlers?.onTransformEnd(item, event),
    onDblClick: (event: Konva.KonvaEventObject<Event>) =>
      handlers?.onDblClick(item, event),
    onDblTap: (event: Konva.KonvaEventObject<Event>) =>
      handlers?.onDblClick(item, event),
  };
  switch (node.shape) {
    case "arrow":
      return (
        <Arrow
          {...node.config}
          {...shared}
          visible={shown && node.config.visible}
        />
      );
    case "line":
      return (
        <Line
          {...node.config}
          {...shared}
          visible={shown && node.config.visible}
        />
      );
    case "rect":
      return (
        <Rect
          {...node.config}
          {...shared}
          visible={shown && node.config.visible}
        />
      );
    case "ellipse":
      return (
        <Ellipse
          {...node.config}
          {...shared}
          visible={shown && node.config.visible}
        />
      );
    default:
      return (
        <Text
          {...node.config}
          {...shared}
          visible={shown && node.config.visible}
        />
      );
  }
}
