import type Konva from "konva";
import * as React from "react";
import { Circle, Layer, Rect, Stage, Transformer } from "react-konva";
import {
  ALL_ANCHORS,
  CORNER_ANCHORS,
  EMPTY_SELECTION,
  FIT_VIEW_MARGIN,
  FRAME_OUTLINE_HEX,
  FRAME_PRESETS,
  HANDLE_SCREEN_RADIUS,
  MARK_ID_PREFIX,
  MIN_HIT_SCREEN_PX,
  PALETTE_HEX,
  ROTATION_SNAP_TOLERANCE,
  ROTATION_SNAPS,
  SELECTION_HEX,
  SNAP_SCREEN_PX,
  WHEEL_ZOOM_STEP,
} from "@/components/Compositor/constants";
import { loadCompositionFonts } from "@/components/Compositor/render/loadCompositionFonts";
import type {
  CompositionAction,
  CompositionImage,
  CompositionPoint,
  CompositionScene,
  CompositorSelection,
  CompositorTool,
  CropRect,
  DraftShape,
  DrawStyle,
  StageView,
} from "@/components/Compositor/types";
import { useElementSize } from "@/components/Compositor/useElementSize";
import { draftToMark } from "@/components/Compositor/utils/draftToMark";
import { extendDraft } from "@/components/Compositor/utils/extendDraft";
import { fitView } from "@/components/Compositor/utils/fitView";
import { fontRequests } from "@/components/Compositor/utils/fontRequests";
import { layerLabel } from "@/components/Compositor/utils/layerLabel";
import { layerNodeConfig } from "@/components/Compositor/utils/layerNodeConfig";
import { listedMarks } from "@/components/Compositor/utils/listedMarks";
import { markNodeConfig } from "@/components/Compositor/utils/markNodeConfig";
import { markTransformPatch } from "@/components/Compositor/utils/markTransformPatch";
import { mintId } from "@/components/Compositor/utils/mintId";
import { snapOffset } from "@/components/Compositor/utils/snapOffset";
import { stagePressIntent } from "@/components/Compositor/utils/stagePressIntent";
import { tagNodeConfig } from "@/components/Compositor/utils/tagNodeConfig";
import { toggleSelection } from "@/components/Compositor/utils/toggleSelection";
import { zoomAt } from "@/components/Compositor/utils/zoomAt";
import { cn } from "@/utils/cn";
import { CropOverlay } from "./CropOverlay";
import { LayerNode } from "./LayerNode";
import { MarkShape } from "./MarkShape";
import { OutsideFrameDim } from "./OutsideFrameDim";
import type { NodeHandlers, StageItemRef } from "./stageTypes";
import { TagNode } from "./TagNode";
import { useLoadedImages } from "./useLoadedImages";
import { useOutsidePointerEnd } from "./useOutsidePointerEnd";
import { useStageTouch } from "./useStageTouch";

export type CompositorStageHandle = { cancelGesture: () => boolean };

export type CompositorStageProps = {
  scene: CompositionScene;
  images: readonly CompositionImage[];
  view: StageView | null;
  onViewChange: (view: StageView) => void;
  tool: CompositorTool;
  panHeld: boolean;
  drawStyle: DrawStyle;
  selection: CompositorSelection;
  onSelectionChange: (selection: CompositorSelection) => void;
  onAction: (action: CompositionAction) => void;
  readOnly: boolean;
  previewLayerId: string | null;
  crop: { layerId: string; draft: CropRect } | null;
  onCropDraftChange: (draft: CropRect) => void;
  onCropRequest: (layerId: string) => void;
  onTextPlace: (point: CompositionPoint) => void;
  onTextEdit: (markId: string) => void;
  editingTextId: string | null;
  onFocusRequest: () => void;
  handleRef: React.RefObject<CompositorStageHandle | null>;
};

const DRAFT_TOOLS = [
  "pen",
  "arrow",
  "rect",
  "ellipse",
] satisfies DraftShape["tool"][];

export function CompositorStage(props: CompositorStageProps) {
  const {
    scene,
    images,
    view,
    onViewChange,
    tool,
    panHeld,
    drawStyle,
    selection,
    readOnly,
    previewLayerId,
    crop,
    onCropDraftChange,
    editingTextId,
    handleRef,
  } = props;
  const boxRef = React.useRef<HTMLDivElement | null>(null);
  const size = useElementSize(boxRef);
  const frame = FRAME_PRESETS[scene.frame];
  const loaded = useLoadedImages(images);
  const nodes = React.useRef(new Map<string, Konva.Node>());
  const transformerRef = React.useRef<Konva.Transformer | null>(null);
  const [draft, setDraft] = React.useState<DraftShape | null>(null);
  const panRef = React.useRef<{
    pointer: CompositionPoint;
    view: StageView;
  } | null>(null);
  const dragRef = React.useRef<{
    id: string;
    start: CompositionPoint;
    ids: string[];
  } | null>(null);
  const current = view ?? { scale: 1, x: 0, y: 0 };

  React.useEffect(() => {
    if (!view && size.width > 0 && size.height > 0) {
      onViewChange(fitView(size, frame, FIT_VIEW_MARGIN));
    }
  }, [view, size, frame, onViewChange]);

  // Konva events fire outside React's render; handlers read the latest props here.
  const latest = React.useRef({ props, current });
  React.useLayoutEffect(() => {
    latest.current = { props, current };
  });

  // Text and tags draw only once their font subsets have loaded: Konva measures
  // text when it is drawn and does not re-measure when a font arrives later.
  const fontKey = JSON.stringify(fontRequests(scene, true));
  const [fontsReadyFor, setFontsReadyFor] = React.useState<string | null>(null);
  React.useEffect(() => {
    let live = true;
    loadCompositionFonts(fontRequests(latest.current.props.scene, true)).then(
      () => {
        if (live) {
          setFontsReadyFor(fontKey);
        }
      },
      () => {
        if (live) {
          setFontsReadyFor(fontKey);
        }
      }
    );
    return () => {
      live = false;
    };
  }, [fontKey]);
  const fontsReady = fontsReadyFor === fontKey;

  /** Puts a node back to its config as derived from the scene: position, size, rotation, scale ±1 by flips. */
  const resetNode = React.useCallback((id: string) => {
    const { props: state, current: viewNow } = latest.current;
    const node = nodes.current.get(id);
    if (!node) {
      return;
    }
    const layer = state.scene.layers.find((item) => item.id === id);
    const mark = state.scene.marks.find((item) => item.id === id);
    if (layer) {
      node.setAttrs(
        layerNodeConfig(
          layer,
          state.images.find((image) => image.id === id)?.source
        )
      );
    } else if (mark) {
      node.setAttrs(
        markNodeConfig(mark, MIN_HIT_SCREEN_PX / viewNow.scale).config
      );
    }
    node.getLayer()?.batchDraw();
  }, []);

  const handlers = React.useMemo((): NodeHandlers => {
    const isSelected = (selected: CompositorSelection, item: StageItemRef) =>
      item.kind === "layer"
        ? selected.layerIds.includes(item.id)
        : selected.markIds.includes(item.id);
    const only = (item: StageItemRef): CompositorSelection =>
      item.kind === "layer"
        ? { layerIds: [item.id], markIds: [] }
        : { layerIds: [], markIds: [item.id] };
    return {
      onNode: (id, node) => {
        if (node) {
          nodes.current.set(id, node);
        } else {
          nodes.current.delete(id);
        }
      },
      onPointerDown: (item, event) => {
        const state = latest.current.props;
        if (
          state.tool !== "select" ||
          state.panHeld ||
          state.crop ||
          event.evt.button === 1
        ) {
          return;
        }
        event.cancelBubble = true;
        state.onFocusRequest();
        if (event.evt.shiftKey) {
          state.onSelectionChange(
            toggleSelection(
              state.selection,
              item.kind === "layer" ? "layer" : "mark",
              item.id
            )
          );
        } else if (!isSelected(state.selection, item)) {
          state.onSelectionChange(only(item));
        }
      },
      onDragStart: (item, event) => {
        // With several nodes selected the Transformer starts a drag on each of
        // the others after the first. Only the node the pointer holds counts.
        const running = dragRef.current;
        if (running && nodes.current.get(running.id)?.isDragging()) {
          return;
        }
        const state = latest.current.props;
        const moving = isSelected(state.selection, item)
          ? state.selection
          : only(item);
        dragRef.current = {
          id: item.id,
          start: event.target.position(),
          ids: [...moving.layerIds, ...moving.markIds],
        };
      },
      onDragMove: (item, event) => {
        const drag = dragRef.current;
        const node = event.target;
        const parent = node.getLayer();
        if (!drag || drag.id !== item.id || !parent) {
          return;
        }
        const { props: state, current: viewNow } = latest.current;
        const rect = node.getClientRect({ relativeTo: parent });
        const snap = snapOffset(
          {
            minX: rect.x,
            minY: rect.y,
            maxX: rect.x + rect.width,
            maxY: rect.y + rect.height,
          },
          FRAME_PRESETS[state.scene.frame],
          SNAP_SCREEN_PX / viewNow.scale
        );
        if (snap.dx !== 0 || snap.dy !== 0) {
          node.position({ x: node.x() + snap.dx, y: node.y() + snap.dy });
        }
      },
      onDragEnd: (item, event) => {
        const drag = dragRef.current;
        if (!drag || drag.id !== item.id) {
          resetNode(item.id);
          return;
        }
        dragRef.current = null;
        const state = latest.current.props;
        const dx = event.target.x() - drag.start.x;
        const dy = event.target.y() - drag.start.y;
        if (dx !== 0 || dy !== 0) {
          state.onAction({
            type: "move",
            layerIds: drag.ids.filter((id) =>
              state.scene.layers.some((layer) => layer.id === id)
            ),
            markIds: drag.ids.filter((id) =>
              state.scene.marks.some((mark) => mark.id === id)
            ),
            dx,
            dy,
          });
        }
        // Back to the scene's values whether or not the owner took the move;
        // react-konva then applies the new props if it did. drag.ids always
        // holds the dragged node and every node the Transformer dragged with it.
        for (const id of drag.ids) {
          resetNode(id);
        }
      },
      onTransformEnd: (item, event) => {
        const state = latest.current.props;
        const node = event.target;
        if (item.kind === "layer") {
          const layer = state.scene.layers.find(
            (entry) => entry.id === item.id
          );
          if (layer) {
            state.onAction({
              type: "layer.update",
              id: item.id,
              patch: {
                x: node.x(),
                y: node.y(),
                rotation: node.rotation(),
                width: layer.width * Math.abs(node.scaleX()),
              },
            });
          }
        } else {
          const mark = state.scene.marks.find((entry) => entry.id === item.id);
          const transform = node.getTransform();
          const patch = mark
            ? markTransformPatch(mark, {
                x: node.x(),
                y: node.y(),
                rotation: node.rotation(),
                scaleX: node.scaleX(),
                scaleY: node.scaleY(),
                mapPoint: (point) => transform.point(point),
              })
            : undefined;
          if (patch) {
            state.onAction({ type: "mark.update", id: item.id, patch });
          }
        }
        resetNode(item.id);
      },
      onDblClick: (item) => {
        const state = latest.current.props;
        if (state.readOnly) {
          return;
        }
        if (item.kind === "layer") {
          state.onCropRequest(item.id);
        } else if (item.kind === "text") {
          state.onTextEdit(item.id);
        }
      },
    };
  }, [resetNode]);

  const cancelGesture = (): boolean => {
    if (draft) {
      setDraft(null);
      return true;
    }
    if (panRef.current) {
      panRef.current = null;
      return true;
    }
    const drag = dragRef.current;
    if (drag) {
      dragRef.current = null;
      for (const id of drag.ids) {
        const node = nodes.current.get(id);
        if (node?.isDragging()) {
          node.stopDrag();
        }
      }
      // stopDrag fires dragend, which with dragRef cleared sends nothing;
      // the Transformer moved the other nodes too, so reset them all.
      for (const id of drag.ids) {
        resetNode(id);
      }
      return true;
    }
    return false;
  };

  React.useImperativeHandle(handleRef, () => ({ cancelGesture }));

  const touch = useStageTouch({
    boxRef,
    view: current,
    onViewChange,
    onPinchStart: () => {
      cancelGesture();
      // A finger that went down on a layer has only registered a pending drag
      // with Konva; end it, or the pinch would drag the layer once it moves.
      for (const node of nodes.current.values()) {
        node.stopDrag();
      }
    },
  });

  const count = selection.layerIds.length + selection.markIds.length;
  const singleLayer =
    count === 1
      ? scene.layers.find((layer) => layer.id === selection.layerIds[0])
      : undefined;
  const singleMark =
    count === 1
      ? scene.marks.find((mark) => mark.id === selection.markIds[0])
      : undefined;
  const attached =
    readOnly || crop || tool !== "select"
      ? []
      : [...selection.layerIds, ...selection.markIds].filter(
          (id) =>
            !(singleMark?.kind === "arrow" && singleMark.id === id) &&
            id !== editingTextId
        );

  React.useEffect(() => {
    const transformer = transformerRef.current;
    if (!transformer) {
      return;
    }
    transformer.nodes(
      attached.flatMap((id) => {
        const node = nodes.current.get(id);
        return node ? [node] : [];
      })
    );
    transformer.getLayer()?.batchDraw();
  });

  const handles =
    count > 1
      ? {
          resizeEnabled: false,
          rotateEnabled: false,
          keepRatio: true,
          enabledAnchors: [],
        }
      : singleLayer
        ? {
            resizeEnabled: true,
            rotateEnabled: true,
            keepRatio: true,
            enabledAnchors: CORNER_ANCHORS,
          }
        : singleMark?.kind === "text"
          ? {
              resizeEnabled: false,
              rotateEnabled: true,
              keepRatio: true,
              enabledAnchors: [],
            }
          : singleMark?.kind === "stroke"
            ? {
                resizeEnabled: true,
                rotateEnabled: true,
                keepRatio: true,
                enabledAnchors: CORNER_ANCHORS,
              }
            : {
                resizeEnabled: true,
                rotateEnabled: true,
                keepRatio: false,
                enabledAnchors: ALL_ANCHORS,
              };

  const panning = tool === "pan" || panHeld;
  const drawing = DRAFT_TOOLS.some((name) => name === tool) || tool === "text";
  const draggable = tool === "select" && !panning && !readOnly && !crop;
  const hitWidth = MIN_HIT_SCREEN_PX / current.scale;
  const draftMark = draft
    ? draftToMark(draft, drawStyle, current.scale, "draft")
    : undefined;
  const cropLayer = crop
    ? scene.layers.find((layer) => layer.id === crop.layerId)
    : undefined;
  const cropSource = crop
    ? images.find((image) => image.id === crop.layerId)?.source
    : undefined;
  const cropElement = crop ? loaded.get(crop.layerId) : undefined;

  const onStagePointerDown = (event: Konva.KonvaEventObject<PointerEvent>) => {
    const state = latest.current.props;
    state.onFocusRequest();
    const stage = event.target.getStage();
    const pointer = stage?.getPointerPosition();
    if (!(stage && pointer)) {
      return;
    }
    const intent = stagePressIntent({
      readOnly,
      crop: crop !== null,
      tool,
      panning: panning || event.evt.button === 1,
      onEmpty:
        event.target === stage || event.target.name() === "frame-background",
    });
    if (intent === "pan") {
      panRef.current = { pointer, view: current };
      return;
    }
    if (intent === "clear") {
      state.onSelectionChange(EMPTY_SELECTION);
      return;
    }
    if (intent === "none") {
      return;
    }
    const world = stage.getRelativePointerPosition();
    if (!world) {
      return;
    }
    if (tool === "text") {
      state.onTextPlace(world);
      return;
    }
    const draftTool = DRAFT_TOOLS.find((name) => name === tool);
    if (draftTool) {
      setDraft({
        tool: draftTool,
        start: world,
        current: world,
        points: [world.x, world.y],
      });
    }
  };

  const onStagePointerMove = (event: Konva.KonvaEventObject<PointerEvent>) => {
    const stage = event.target.getStage();
    if (!stage) {
      return;
    }
    const pan = panRef.current;
    if (pan) {
      const pointer = stage.getPointerPosition();
      if (pointer) {
        onViewChange({
          ...pan.view,
          x: pan.view.x + pointer.x - pan.pointer.x,
          y: pan.view.y + pointer.y - pan.pointer.y,
        });
      }
      return;
    }
    if (draft) {
      const world = stage.getRelativePointerPosition();
      if (world) {
        setDraft(extendDraft(draft, world, current.scale));
      }
    }
  };

  const onStagePointerUp = () => {
    if (panRef.current) {
      panRef.current = null;
      return;
    }
    if (draft) {
      const state = latest.current.props;
      const mark = draftToMark(
        draft,
        drawStyle,
        current.scale,
        mintId(MARK_ID_PREFIX)
      );
      setDraft(null);
      if (mark) {
        state.onAction({ type: "mark.add", mark });
        state.onSelectionChange({ layerIds: [], markIds: [mark.id] });
      }
    }
  };

  useOutsidePointerEnd(boxRef, onStagePointerUp);

  const onWheel = (event: Konva.KonvaEventObject<WheelEvent>) => {
    event.evt.preventDefault();
    const pointer = event.target.getStage()?.getPointerPosition();
    if (!pointer) {
      return;
    }
    const factor = event.evt.ctrlKey
      ? Math.exp(-event.evt.deltaY * 0.01)
      : event.evt.deltaY < 0
        ? WHEEL_ZOOM_STEP
        : 1 / WHEEL_ZOOM_STEP;
    onViewChange(zoomAt(current, pointer, factor));
  };

  const arrowSelected =
    singleMark?.kind === "arrow" && draggable ? singleMark : undefined;

  return (
    <div
      className="absolute inset-0 touch-none"
      data-testid="compositor-stage"
      ref={boxRef}
      {...touch}
    >
      {size.width > 0 && size.height > 0 ? (
        <Stage
          className={cn(
            panning ? "cursor-grab" : drawing && "cursor-crosshair"
          )}
          height={size.height}
          onPointerCancel={onStagePointerUp}
          onPointerDown={onStagePointerDown}
          onPointerMove={onStagePointerMove}
          onPointerUp={onStagePointerUp}
          onWheel={onWheel}
          scaleX={current.scale}
          scaleY={current.scale}
          width={size.width}
          x={current.x}
          y={current.y}
        >
          <Layer>
            {scene.background === "transparent" ? null : (
              <Rect
                fill={PALETTE_HEX[scene.background]}
                height={frame.height}
                name="frame-background"
                width={frame.width}
              />
            )}
            {scene.layers.map((layer) => (
              <LayerNode
                draggable={draggable}
                element={loaded.get(layer.id)}
                handlers={handlers}
                key={layer.id}
                label={layerLabel(layer.id, images)}
                layer={layer}
                previewing={previewLayerId === layer.id}
                shown={crop?.layerId !== layer.id}
                source={images.find((image) => image.id === layer.id)?.source}
              />
            ))}
            {scene.marks.map((mark) => (
              <MarkShape
                draggable={draggable}
                handlers={handlers}
                id={mark.id}
                key={mark.id}
                kind={mark.kind}
                listening={!crop}
                node={markNodeConfig(mark, hitWidth)}
                shown={
                  mark.id !== editingTextId &&
                  (mark.kind !== "text" || fontsReady)
                }
              />
            ))}
            {scene.tagsShown && fontsReady
              ? listedMarks(scene).map(({ mark, number }) => (
                  <TagNode
                    key={mark.id}
                    tag={tagNodeConfig(mark, number, frame)}
                  />
                ))
              : null}
          </Layer>
          <Layer listening={false}>
            <OutsideFrameDim box={size} frame={frame} view={current} />
            <Rect
              height={frame.height}
              stroke={FRAME_OUTLINE_HEX}
              strokeWidth={1 / current.scale}
              width={frame.width}
            />
            {draftMark ? (
              <MarkShape
                draggable={false}
                id="draft"
                kind={draftMark.kind}
                listening={false}
                node={markNodeConfig(draftMark)}
                shown
              />
            ) : null}
          </Layer>
          <Layer>
            <Transformer
              anchorStroke={SELECTION_HEX}
              borderStroke={SELECTION_HEX}
              enabledAnchors={handles.enabledAnchors}
              flipEnabled={false}
              ignoreStroke
              keepRatio={handles.keepRatio}
              onTransform={(event) => {
                const shift =
                  event.evt instanceof MouseEvent && event.evt.shiftKey;
                transformerRef.current?.rotationSnaps(
                  shift ? ROTATION_SNAPS : []
                );
              }}
              ref={transformerRef}
              resizeEnabled={handles.resizeEnabled}
              rotateEnabled={handles.rotateEnabled}
              rotationSnapTolerance={ROTATION_SNAP_TOLERANCE}
            />
            {arrowSelected
              ? (["from", "to"] satisfies ("from" | "to")[]).map((end) => (
                  <Circle
                    draggable
                    fill="#ffffff"
                    key={end}
                    onDragEnd={(event) => {
                      const point = event.target.position();
                      event.target.position(arrowSelected[end]);
                      latest.current.props.onAction({
                        type: "mark.update",
                        id: arrowSelected.id,
                        patch: end === "from" ? { from: point } : { to: point },
                      });
                    }}
                    radius={HANDLE_SCREEN_RADIUS / current.scale}
                    stroke={SELECTION_HEX}
                    strokeWidth={2 / current.scale}
                    x={arrowSelected[end].x}
                    y={arrowSelected[end].y}
                  />
                ))
              : null}
            {cropLayer && cropSource && cropElement && crop ? (
              <CropOverlay
                draft={crop.draft}
                element={cropElement}
                layer={cropLayer}
                onDraftChange={onCropDraftChange}
                source={cropSource}
              />
            ) : null}
          </Layer>
        </Stage>
      ) : null}
    </div>
  );
}
