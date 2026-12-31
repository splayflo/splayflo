import { memo } from "react";
import { IconButton } from "@/components/Button";
import {
  COLOUR_WORDS,
  COMPOSITION_LIMITS,
  DRAWING_TOOLS,
  FRAME_PRESET_IDS,
  FRAME_PRESETS,
  LINE_WIDTH_LABELS,
  LINE_WIDTHS,
  PALETTE_COLORS,
  PALETTE_SWATCH_CLASS,
} from "@/components/Compositor/constants";
import type {
  CompositorTool,
  DrawStyle,
  FramePresetId,
  LineWidth,
  PaletteColor,
} from "@/components/Compositor/types";
import { RatioTileGroup } from "@/components/RatioTileGroup";
import { SegmentedControl } from "@/components/SegmentedControl";
import { TooltipProvider } from "@/components/Tooltip";
import type { IconComponent } from "@/icons";
import {
  Circle,
  Hand,
  Hash,
  Maximize,
  MousePointer2,
  MoveUpRight,
  Pencil,
  Redo2,
  Square,
  Type,
  Undo2,
} from "@/icons";
import { cn } from "@/utils/cn";
import { HoverName } from "./HoverName";

const TOOL_BUTTONS: {
  tool: CompositorTool;
  label: string;
  icon: IconComponent;
}[] = [
  { tool: "select", label: "Select (V)", icon: MousePointer2 },
  { tool: "pan", label: "Pan (H)", icon: Hand },
  { tool: "pen", label: "Pen (P)", icon: Pencil },
  { tool: "arrow", label: "Arrow (A)", icon: MoveUpRight },
  { tool: "rect", label: "Box (R)", icon: Square },
  { tool: "ellipse", label: "Ellipse (O)", icon: Circle },
  { tool: "text", label: "Text (T)", icon: Type },
];

const SWATCH_CLASS =
  "size-5 rounded-full border border-border disabled:pointer-events-none disabled:opacity-50";
const TRANSPARENT_SWATCH_CLASS =
  "bg-[repeating-conic-gradient(#d4d4d4_0%_25%,#ffffff_0%_50%)] bg-[length:8px_8px]";

export type CompositorToolbarProps = {
  tool: CompositorTool;
  onToolChange: (tool: CompositorTool) => void;
  drawStyle: DrawStyle;
  onColor: (color: PaletteColor) => void;
  onLineWidth: (lineWidth: LineWidth) => void;
  frame: FramePresetId;
  onFrame: (frame: FramePresetId) => void;
  background: PaletteColor | "transparent";
  onBackground: (background: PaletteColor | "transparent") => void;
  tagsShown: boolean;
  onTagsShown: (shown: boolean) => void;
  zoom: number;
  onFitView: () => void;
  markLimitReached: boolean;
  readOnly: boolean;
  /** Absent: no Undo button. A touch screen has no Cmd+Z, so the editor's own undo needs one. */
  onUndo?: () => void;
  /** Absent: no Redo button. */
  onRedo?: () => void;
  canUndo: boolean;
  canRedo: boolean;
};

const LINE_WIDTH_ITEMS = LINE_WIDTHS.map((value) => ({
  value,
  label: LINE_WIDTH_LABELS[value],
}));

const FRAME_ITEMS = FRAME_PRESET_IDS.map((id) => ({
  value: id,
  label: id,
  ratio: FRAME_PRESETS[id],
}));

// The bar is cut into memoised sections: a zoom or pan tick changes one
// number, and re-rendering forty buttons for it cost more than the frame
// itself in a development build.

const ToolButtons = memo(function ToolButtons({
  tool,
  drawingOff,
  onToolChange,
}: {
  tool: CompositorTool;
  drawingOff: boolean;
  onToolChange: (tool: CompositorTool) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      {TOOL_BUTTONS.map(({ tool: value, label, icon }) => {
        const drawing = DRAWING_TOOLS.some((name) => name === value);
        return (
          <HoverName key={value} name={label}>
            <IconButton
              aria-pressed={tool === value}
              disabled={drawing && drawingOff}
              icon={icon}
              label={label}
              onClick={() => onToolChange(value)}
              size="xs"
              variant={tool === value ? "surface" : "plain"}
            />
          </HoverName>
        );
      })}
    </div>
  );
});

const ColourSwatches = memo(function ColourSwatches({
  color: current,
  readOnly,
  onColor,
}: {
  color: PaletteColor;
  readOnly: boolean;
  onColor: (color: PaletteColor) => void;
}) {
  return (
    <fieldset aria-label="Colour" className="flex min-w-0 items-center gap-1">
      <span className="mr-1 text-muted-foreground text-xs">Colour</span>
      {PALETTE_COLORS.map((color) => (
        <HoverName key={color} name={COLOUR_WORDS[color]}>
          <button
            aria-label={`Colour ${COLOUR_WORDS[color]}`}
            aria-pressed={current === color}
            className={cn(
              SWATCH_CLASS,
              PALETTE_SWATCH_CLASS[color],
              current === color && "ring-2 ring-ring ring-offset-1"
            )}
            disabled={readOnly}
            onClick={() => onColor(color)}
            type="button"
          />
        </HoverName>
      ))}
    </fieldset>
  );
});

const LineWidthControl = memo(function LineWidthControl({
  lineWidth,
  readOnly,
  onLineWidth,
}: {
  lineWidth: LineWidth;
  readOnly: boolean;
  onLineWidth: (lineWidth: LineWidth) => void;
}) {
  return (
    <SegmentedControl
      className="w-52 shrink-0"
      disabled={readOnly}
      items={LINE_WIDTH_ITEMS}
      onValueChange={(value) => {
        const width = LINE_WIDTHS.find((name) => name === value);
        if (width) {
          onLineWidth(width);
        }
      }}
      value={lineWidth}
    />
  );
});

const FramePicker = memo(function FramePicker({
  frame,
  readOnly,
  onFrame,
}: {
  frame: FramePresetId;
  readOnly: boolean;
  onFrame: (frame: FramePresetId) => void;
}) {
  return (
    <RatioTileGroup
      className="w-72 shrink-0"
      disabled={readOnly}
      items={FRAME_ITEMS}
      onValueChange={(value) => {
        const id = FRAME_PRESET_IDS.find((name) => name === value);
        if (id) {
          onFrame(id);
        }
      }}
      value={frame}
    />
  );
});

const BackgroundSwatches = memo(function BackgroundSwatches({
  background,
  readOnly,
  onBackground,
}: {
  background: PaletteColor | "transparent";
  readOnly: boolean;
  onBackground: (background: PaletteColor | "transparent") => void;
}) {
  return (
    <fieldset
      aria-label="Background"
      className="flex min-w-0 items-center gap-1"
    >
      <span className="mr-1 text-muted-foreground text-xs">Background</span>
      {PALETTE_COLORS.map((color) => (
        <HoverName key={color} name={COLOUR_WORDS[color]}>
          <button
            aria-label={`Background ${COLOUR_WORDS[color]}`}
            aria-pressed={background === color}
            className={cn(
              SWATCH_CLASS,
              "rounded-sm",
              PALETTE_SWATCH_CLASS[color],
              background === color && "ring-2 ring-ring ring-offset-1"
            )}
            disabled={readOnly}
            onClick={() => onBackground(color)}
            type="button"
          />
        </HoverName>
      ))}
      <HoverName name="Transparent">
        <button
          aria-label="Background transparent"
          aria-pressed={background === "transparent"}
          className={cn(
            SWATCH_CLASS,
            "rounded-sm",
            TRANSPARENT_SWATCH_CLASS,
            background === "transparent" && "ring-2 ring-ring ring-offset-1"
          )}
          disabled={readOnly}
          onClick={() => onBackground("transparent")}
          type="button"
        />
      </HoverName>
    </fieldset>
  );
});

const ViewButtons = memo(function ViewButtons({
  tagsShown,
  readOnly,
  onTagsShown,
  onFitView,
}: {
  tagsShown: boolean;
  readOnly: boolean;
  onTagsShown: (shown: boolean) => void;
  onFitView: () => void;
}) {
  return (
    <>
      <HoverName name="Number tags">
        <IconButton
          aria-pressed={tagsShown}
          disabled={readOnly}
          icon={Hash}
          label="Number tags"
          onClick={() => onTagsShown(!tagsShown)}
          size="xs"
          variant={tagsShown ? "surface" : "plain"}
        />
      </HoverName>
      <HoverName name="Fit view">
        <IconButton
          icon={Maximize}
          label="Fit view"
          onClick={onFitView}
          size="xs"
          variant="plain"
        />
      </HoverName>
    </>
  );
});

const HistoryButtons = memo(function HistoryButtons({
  canUndo,
  canRedo,
  readOnly,
  onUndo,
  onRedo,
}: {
  canUndo: boolean;
  canRedo: boolean;
  readOnly: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
}) {
  return (
    <div className="flex items-center gap-1">
      {onUndo ? (
        <HoverName name="Undo (Cmd+Z)">
          <IconButton
            disabled={readOnly || !canUndo}
            icon={Undo2}
            label="Undo (Cmd+Z)"
            onClick={onUndo}
            size="xs"
            variant="plain"
          />
        </HoverName>
      ) : null}
      {onRedo ? (
        <HoverName name="Redo (Shift+Cmd+Z)">
          <IconButton
            disabled={readOnly || !canRedo}
            icon={Redo2}
            label="Redo (Shift+Cmd+Z)"
            onClick={onRedo}
            size="xs"
            variant="plain"
          />
        </HoverName>
      ) : null}
    </div>
  );
});

export const CompositorToolbar = memo(function CompositorToolbar({
  tool,
  onToolChange,
  drawStyle,
  onColor,
  onLineWidth,
  frame,
  onFrame,
  background,
  onBackground,
  tagsShown,
  onTagsShown,
  zoom,
  onFitView,
  markLimitReached,
  readOnly,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
}: CompositorToolbarProps) {
  return (
    <TooltipProvider>
      <div
        aria-label="Compositor tools"
        className="flex flex-wrap items-center gap-3 border-glass-inset-border border-b px-4 py-2"
        role="toolbar"
      >
        {onUndo || onRedo ? (
          <HistoryButtons
            canRedo={canRedo}
            canUndo={canUndo}
            onRedo={onRedo}
            onUndo={onUndo}
            readOnly={readOnly}
          />
        ) : null}
        <ToolButtons
          drawingOff={readOnly || markLimitReached}
          onToolChange={onToolChange}
          tool={tool}
        />
        <ColourSwatches
          color={drawStyle.color}
          onColor={onColor}
          readOnly={readOnly}
        />
        <LineWidthControl
          lineWidth={drawStyle.lineWidth}
          onLineWidth={onLineWidth}
          readOnly={readOnly}
        />
        <FramePicker frame={frame} onFrame={onFrame} readOnly={readOnly} />
        <BackgroundSwatches
          background={background}
          onBackground={onBackground}
          readOnly={readOnly}
        />
        <ViewButtons
          onFitView={onFitView}
          onTagsShown={onTagsShown}
          readOnly={readOnly}
          tagsShown={tagsShown}
        />
        <span className="text-muted-foreground text-xs tabular-nums">
          {Math.round(zoom * 100)}%
        </span>
        {markLimitReached ? (
          <span className="text-muted-foreground text-xs">
            {COMPOSITION_LIMITS.marks} marks is the limit. Remove one to draw
            again.
          </span>
        ) : null}
      </div>
    </TooltipProvider>
  );
});
