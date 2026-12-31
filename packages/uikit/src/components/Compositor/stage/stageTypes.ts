import type Konva from "konva";
import type { MarkKind } from "@/components/Compositor/types";

export type StageItemKind = "layer" | MarkKind;
export type StageItemRef = { id: string; kind: StageItemKind };

export type NodeHandlers = {
  onPointerDown: (
    item: StageItemRef,
    event: Konva.KonvaEventObject<PointerEvent>
  ) => void;
  onDragStart: (
    item: StageItemRef,
    event: Konva.KonvaEventObject<DragEvent>
  ) => void;
  onDragMove: (
    item: StageItemRef,
    event: Konva.KonvaEventObject<DragEvent>
  ) => void;
  onDragEnd: (
    item: StageItemRef,
    event: Konva.KonvaEventObject<DragEvent>
  ) => void;
  onTransformEnd: (
    item: StageItemRef,
    event: Konva.KonvaEventObject<Event>
  ) => void;
  onDblClick: (
    item: StageItemRef,
    event: Konva.KonvaEventObject<Event>
  ) => void;
  onNode: (id: string, node: Konva.Node | null) => void;
};
