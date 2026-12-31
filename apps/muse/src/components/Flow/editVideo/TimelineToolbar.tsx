import { Button, Node as FlowNode } from "@splayflo/uikit";
import {
  CopyPlus,
  Magnet,
  Plus,
  Redo2,
  Scissors,
  Trash2,
  Undo2,
  UnfoldHorizontal,
  ZoomIn,
  ZoomOut,
} from "@splayflo/uikit/icons";
import type { TimelineCommand } from "./types";
import type { EditorProps, useVideoEditor } from "./useVideoEditor";

export function TimelineToolbar({
  editor,
  history,
  command,
  split,
  duplicate,
  remove,
  canSplit,
  snap,
  setSnap,
  zoom,
  setZoom,
}: {
  editor: ReturnType<typeof useVideoEditor>;
  history: EditorProps["history"];
  command: TimelineCommand;
  split: () => void;
  duplicate: () => void;
  remove: () => void;
  canSplit: boolean;
  snap: boolean;
  setSnap: (value: boolean) => void;
  zoom: number;
  setZoom: (value: number) => void;
}) {
  const { locked, ripple, setRipple, selected } = editor;
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-glass-inset-border border-y bg-glass-inset-bg px-2 py-2 sm:gap-2 sm:px-3 lg:justify-start">
      <div className="flex items-center gap-0.5">
        <FlowNode.Action
          aria-label="Undo edit"
          disabled={!history?.canUndo}
          onClick={history?.undo}
          title="Undo · ⌘Z"
        >
          <Undo2 />
        </FlowNode.Action>
        <FlowNode.Action
          aria-label="Redo edit"
          disabled={!history?.canRedo}
          onClick={history?.redo}
          title="Redo · ⇧⌘Z"
        >
          <Redo2 />
        </FlowNode.Action>
      </div>
      <span className="h-4 w-px shrink-0 bg-border" />
      <div className="flex items-center gap-0.5">
        <Button
          aria-label="Split"
          disabled={locked || !canSplit}
          leftIcon={Scissors}
          onClick={split}
          size="xs"
          title="Split at playhead · S"
          variant="plain"
        >
          <span className="hidden min-[390px]:inline">Split</span>
        </Button>
        <FlowNode.Action
          aria-label="Duplicate clip"
          disabled={locked || !selected}
          onClick={duplicate}
          title="Duplicate clip · ⌘D"
        >
          <CopyPlus />
        </FlowNode.Action>
        <FlowNode.Action
          aria-label="Delete clip"
          disabled={locked || !selected}
          onClick={remove}
          title="Delete selected clip"
          tone="danger"
        >
          <Trash2 />
        </FlowNode.Action>
      </div>
      <span className="h-4 w-px shrink-0 bg-border" />
      <div className="flex items-center gap-1">
        <Button
          aria-label="Ripple"
          aria-pressed={ripple}
          disabled={locked}
          leftIcon={UnfoldHorizontal}
          onClick={() => setRipple(!ripple)}
          size="xs"
          title="Ripple shifts following clips on the same track"
          variant={ripple ? "surface" : "plain"}
        >
          <span className="hidden sm:inline">Ripple</span>
        </Button>
        <Button
          aria-label="Snap"
          aria-pressed={snap}
          disabled={locked}
          leftIcon={Magnet}
          onClick={() => setSnap(!snap)}
          size="xs"
          title="Snap to nearby cuts and playhead · hold Alt to bypass"
          variant={snap ? "surface" : "plain"}
        >
          <span className="hidden sm:inline">Snap</span>
        </Button>
      </div>
      <span className="hidden h-4 w-px shrink-0 bg-border lg:block" />
      <div className="flex w-full items-center gap-1 lg:w-auto lg:flex-1">
        <Button
          aria-label="Add video track"
          disabled={locked}
          leftIcon={Plus}
          onClick={() =>
            command("video", { type: "addTrack", newId: crypto.randomUUID() })
          }
          size="xs"
          title="Add video track"
          variant="plain"
        >
          Video
        </Button>
        <Button
          aria-label="Add audio track"
          disabled={locked}
          leftIcon={Plus}
          onClick={() =>
            command("audio", { type: "addTrack", newId: crypto.randomUUID() })
          }
          size="xs"
          title="Add audio track"
          variant="plain"
        >
          Audio
        </Button>
        <div className="ml-auto flex items-center gap-1">
          <FlowNode.Action
            aria-label="Zoom out"
            disabled={zoom <= 1}
            onClick={() => setZoom(Math.max(1, zoom / 2))}
            title="Zoom out"
          >
            <ZoomOut />
          </FlowNode.Action>
          <Button
            aria-label="Fit timeline"
            onClick={() => setZoom(1)}
            size="xs"
            title="Fit timeline"
            variant="plain"
          >
            <span className="min-w-[3ch]">
              {zoom === 1 ? "Fit" : `${zoom}×`}
            </span>
          </Button>
          <FlowNode.Action
            aria-label="Zoom in"
            disabled={zoom >= 64}
            onClick={() => setZoom(Math.min(64, zoom * 2))}
            title="Zoom in"
          >
            <ZoomIn />
          </FlowNode.Action>
        </div>
      </div>
    </div>
  );
}
