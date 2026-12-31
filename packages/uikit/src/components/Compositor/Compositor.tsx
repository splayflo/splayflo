import * as React from "react";
import {
  COMPOSITION_LIMITS,
  COMPOSITOR_SLOT,
  DEFAULT_DRAW_STYLE,
  DRAWING_TOOLS,
  EMPTY_SELECTION,
  MARK_ID_PREFIX,
} from "@/components/Compositor/constants";
import { compositorKeyCommand } from "@/components/Compositor/keys/compositorKeyCommand";
import { CompositorToolbar } from "@/components/Compositor/panels/CompositorToolbar";
import { Inspector } from "@/components/Compositor/panels/Inspector";
import { LayersPanel } from "@/components/Compositor/panels/LayersPanel";
import type { CompositorStageHandle } from "@/components/Compositor/stage/CompositorStage";
import { TextDraftField } from "@/components/Compositor/TextDraftField";
import type {
  CompositionAction,
  CompositionPoint,
  CompositorProps,
  CompositorSelection,
  CompositorTool,
  CropRect,
  DrawStyle,
  FramePresetId,
  LineWidth,
  PaletteColor,
  StageView,
  TextDraft,
} from "@/components/Compositor/types";
import { useStableCallback } from "@/components/Compositor/useStableCallback";
import { useStableImages } from "@/components/Compositor/useStableImages";
import { applyCropToLayer } from "@/components/Compositor/utils/applyCropToLayer";
import { mintId } from "@/components/Compositor/utils/mintId";
import { pruneSelection } from "@/components/Compositor/utils/pruneSelection";
import { EditorOverlay, useEditorKeyGuard } from "@/components/EditorOverlay";
import { isTextField } from "@/components/EditorOverlay/isTextField";

// Konva loads with the first stage, never with UIKit's barrel.
export const preloadCompositorStage = () =>
  import("@/components/Compositor/stage/CompositorStage");
const CompositorStage = React.lazy(() =>
  preloadCompositorStage().then((module) => ({
    default: module.CompositorStage,
  }))
);

export function Compositor({
  title,
  scene,
  images: imagesProp,
  onAction,
  onUndo,
  onRedo,
  canUndo = true,
  canRedo = true,
  onHistoryKey,
  onClose,
  readOnly = false,
  footer,
}: CompositorProps) {
  const images = useStableImages(imagesProp);
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const stageHandle = React.useRef<CompositorStageHandle | null>(null);
  const [tool, setTool] = React.useState<CompositorTool>("select");
  const [rawSelection, setSelection] =
    React.useState<CompositorSelection>(EMPTY_SELECTION);
  const [drawStyle, setDrawStyle] =
    React.useState<DrawStyle>(DEFAULT_DRAW_STYLE);
  const [view, setView] = React.useState<StageView | null>(null);
  const [panHeld, setPanHeld] = React.useState(false);
  const [crop, setCrop] = React.useState<{
    layerId: string;
    draft: CropRect;
  } | null>(null);
  const [text, setText] = React.useState<{
    key: string;
    draft: TextDraft;
  } | null>(null);
  const [previewLayerId, setPreviewLayerId] = React.useState<string | null>(
    null
  );

  const selection = pruneSelection(rawSelection, scene);
  const selectedCount = selection.layerIds.length + selection.markIds.length;
  const markLimitReached = scene.marks.length >= COMPOSITION_LIMITS.marks;
  const activeTool: CompositorTool =
    (markLimitReached || readOnly) &&
    DRAWING_TOOLS.some((name) => name === tool)
      ? "select"
      : tool;

  // Stable, so the memoised panels do not re-render when the owner hands in a
  // new `onAction` on every render.
  const send = useStableCallback((action: CompositionAction) => {
    if (!readOnly) {
      onAction(action);
    }
  });
  const undo = useStableCallback(() => onUndo?.());
  const redo = useStableCallback(() => onRedo?.());
  const focusRoot = React.useCallback(() => {
    rootRef.current?.focus();
  }, []);

  const startCrop = useStableCallback((layerId: string) => {
    const layer = scene.layers.find((item) => item.id === layerId);
    const source = images.find((image) => image.id === layerId)?.source;
    if (readOnly || !layer || !source) {
      return;
    }
    setSelection({ layerIds: [layerId], markIds: [] });
    setCrop({ layerId, draft: layer.crop });
  });

  const applyCrop = (): boolean => {
    if (!crop) {
      return false;
    }
    const layer = scene.layers.find((item) => item.id === crop.layerId);
    const source = images.find((image) => image.id === crop.layerId)?.source;
    if (layer && source) {
      send({
        type: "layer.update",
        id: layer.id,
        patch: applyCropToLayer(layer, source, crop.draft),
      });
    }
    setCrop(null);
    focusRoot();
    return true;
  };

  const startText = (draft: TextDraft) => {
    if (!readOnly) {
      setText({ key: mintId("t_"), draft });
    }
  };
  const placeText = (point: CompositionPoint) =>
    startText({
      markId: null,
      x: point.x,
      y: point.y,
      text: "",
      size: drawStyle.textSize,
      color: drawStyle.color,
      rotation: 0,
    });
  const editText = useStableCallback((markId: string) => {
    const mark = scene.marks.find((item) => item.id === markId);
    if (mark?.kind === "text") {
      startText({
        markId,
        x: mark.x,
        y: mark.y,
        text: mark.text,
        size: mark.size,
        color: mark.color,
        rotation: mark.rotation,
      });
    }
  });
  const commitText = () => {
    const draft = text?.draft;
    setText(null);
    focusRoot();
    if (!draft) {
      return;
    }
    if (draft.markId === null) {
      if (draft.text.trim() === "") {
        return;
      }
      const id = mintId(MARK_ID_PREFIX);
      send({
        type: "mark.add",
        mark: {
          id,
          kind: "text",
          x: draft.x,
          y: draft.y,
          text: draft.text,
          size: draft.size,
          color: draft.color,
          lineWidth: drawStyle.lineWidth,
          note: "",
          hidden: false,
          rotation: draft.rotation,
        },
      });
      setSelection({ layerIds: [], markIds: [id] });
    } else if (draft.text.trim() === "") {
      send({ type: "remove", layerIds: [], markIds: [draft.markId] });
    } else {
      send({
        type: "mark.update",
        id: draft.markId,
        patch: { text: draft.text },
      });
    }
  };

  const removeSelection = () => {
    if (selectedCount === 0 || readOnly) {
      return;
    }
    send({
      type: "remove",
      layerIds: selection.layerIds,
      markIds: selection.markIds,
    });
    setSelection(EMPTY_SELECTION);
    focusRoot();
  };

  const cancelOne = (): boolean => {
    if (stageHandle.current?.cancelGesture()) {
      return true;
    }
    if (text) {
      setText(null);
      focusRoot();
      return true;
    }
    if (crop) {
      setCrop(null);
      return true;
    }
    if (selectedCount > 0) {
      setSelection(EMPTY_SELECTION);
      return true;
    }
    return false;
  };

  const onKey = (event: KeyboardEvent): boolean => {
    if (onHistoryKey?.(event)) {
      return true;
    }
    const inText = isTextField(event.target);
    const command = compositorKeyCommand({
      key: event.key,
      shiftKey: event.shiftKey,
      mod: event.metaKey || event.ctrlKey,
      altKey: event.altKey,
      inText,
    });
    switch (command.type) {
      case "escape":
        // Radix closed a hover name with this Escape (it prevents the default);
        // it does nothing else.
        if (event.defaultPrevented) {
          return true;
        }
        if (inText) {
          if (event.target instanceof HTMLElement) {
            event.target.blur();
          }
          focusRoot();
          return true;
        }
        return cancelOne();
      case "undo":
        event.preventDefault();
        onUndo?.();
        return true;
      case "redo":
        event.preventDefault();
        onRedo?.();
        return true;
      case "delete":
        event.preventDefault();
        removeSelection();
        return true;
      case "pan-hold":
        event.preventDefault();
        setPanHeld(true);
        return true;
      case "tool":
        setTool(command.tool);
        return true;
      case "apply-crop":
        return applyCrop();
      default:
        return false;
    }
  };

  const { onKeyDown } = useEditorKeyGuard({
    rootRef,
    slot: COMPOSITOR_SLOT,
    onKey,
  });

  React.useEffect(() => {
    focusRoot();
  }, [focusRoot]);

  // Pan-hold ends on the first Space release anywhere in the window, and when
  // the window or the page goes away: a keyup aimed at the footer or the Close
  // button never reaches the root's own onKeyUp.
  React.useEffect(() => {
    if (!panHeld) {
      return;
    }
    const end = () => setPanHeld(false);
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === " ") {
        end();
      }
    };
    // Blur does not bubble, so a bubble-phase listener on window hears only the
    // window's own blur, never a control losing focus inside the page (a press
    // on the stage focuses the root).
    const onBlur = () => end();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        end();
      }
    };
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [panHeld]);

  const applyColor = useStableCallback((color: PaletteColor) => {
    setDrawStyle((style) => ({ ...style, color }));
    if (selection.markIds.length > 0) {
      send({ type: "marks.style", ids: selection.markIds, patch: { color } });
    }
  });
  const applyLineWidth = useStableCallback((lineWidth: LineWidth) => {
    setDrawStyle((style) => ({ ...style, lineWidth }));
    if (selection.markIds.length > 0) {
      send({
        type: "marks.style",
        ids: selection.markIds,
        patch: { lineWidth },
      });
    }
  });

  const setBackground = useStableCallback(
    (background: PaletteColor | "transparent") =>
      send({ type: "scene.update", patch: { background } })
  );
  const fitView = useStableCallback(() => setView(null));
  const setFrame = useStableCallback((frame: FramePresetId) => {
    send({ type: "frame.set", frame });
    setView(null);
  });
  const setTagsShown = useStableCallback((tagsShown: boolean) =>
    send({ type: "scene.update", patch: { tagsShown } })
  );
  const applyCropFromInspector = useStableCallback(() => {
    applyCrop();
  });
  const cancelCrop = useStableCallback(() => {
    setCrop(null);
    focusRoot();
  });

  return (
    <EditorOverlay
      dataSlot={COMPOSITOR_SLOT}
      footer={footer}
      onClose={onClose}
      title={title}
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the editor root is a focusable key sink; useEditorKeyGuard owns its keyboard handling */}
      {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: same key sink */}
      <div
        className="flex min-h-0 flex-1 flex-col outline-none"
        data-testid="compositor-root"
        onKeyDown={onKeyDown}
        onKeyUp={(event) => {
          if (event.key === " ") {
            setPanHeld(false);
          }
        }}
        ref={rootRef}
        tabIndex={-1}
      >
        <CompositorToolbar
          background={scene.background}
          canRedo={canRedo}
          canUndo={canUndo}
          drawStyle={drawStyle}
          frame={scene.frame}
          markLimitReached={markLimitReached}
          onBackground={setBackground}
          onColor={applyColor}
          onFitView={fitView}
          onFrame={setFrame}
          onLineWidth={applyLineWidth}
          onRedo={onRedo ? redo : undefined}
          onTagsShown={setTagsShown}
          onToolChange={setTool}
          onUndo={onUndo ? undo : undefined}
          readOnly={readOnly}
          tagsShown={scene.tagsShown}
          tool={activeTool}
          zoom={view?.scale ?? 1}
        />

        <div
          className="grid min-h-0 flex-1 grid-cols-[13rem_minmax(0,1fr)_17rem]"
          data-slot="composition-workspace"
        >
          <LayersPanel
            images={images}
            onAction={send}
            onSelect={setSelection}
            readOnly={readOnly}
            scene={scene}
            selection={selection}
          />

          <div className="relative min-h-0 min-w-0 bg-muted/40">
            <React.Suspense
              fallback={
                <p className="p-4 text-muted-foreground text-sm">
                  Loading the stage…
                </p>
              }
            >
              <CompositorStage
                crop={crop}
                drawStyle={drawStyle}
                editingTextId={text?.draft.markId ?? null}
                handleRef={stageHandle}
                images={images}
                onAction={send}
                onCropDraftChange={(draft) =>
                  setCrop((current) =>
                    current ? { ...current, draft } : current
                  )
                }
                onCropRequest={startCrop}
                onFocusRequest={focusRoot}
                onSelectionChange={setSelection}
                onTextEdit={editText}
                onTextPlace={placeText}
                onViewChange={setView}
                panHeld={panHeld}
                previewLayerId={previewLayerId}
                readOnly={readOnly}
                scene={scene}
                selection={selection}
                tool={activeTool}
                view={view}
              />
            </React.Suspense>
            {text && view ? (
              <TextDraftField
                draft={text.draft}
                key={text.key}
                onCancel={() => {
                  setText(null);
                  focusRoot();
                }}
                onChange={(value) =>
                  setText((current) =>
                    current
                      ? { ...current, draft: { ...current.draft, text: value } }
                      : current
                  )
                }
                onCommit={commitText}
                view={view}
              />
            ) : null}
          </div>

          <Inspector
            cropLayerId={crop?.layerId ?? null}
            images={images}
            onAction={send}
            onApplyCrop={applyCropFromInspector}
            onCancelCrop={cancelCrop}
            onCrop={startCrop}
            onEditText={editText}
            onFocusRoot={focusRoot}
            onPreviewChange={setPreviewLayerId}
            onSelectionChange={setSelection}
            readOnly={readOnly}
            scene={scene}
            selection={selection}
          />
        </div>
      </div>
    </EditorOverlay>
  );
}
