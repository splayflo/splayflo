import { AnimatePresence } from "motion/react";
import { useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/DropdownMenu";
import { ExpandBlock } from "@/components/ExpandBlock";
import { Node } from "@/components/NodeUI/Node";
import { DepthEncoding } from "@/components/NodeUI/presets/depthMap/DepthEncoding";
import { depthAspectsMatch } from "@/components/NodeUI/presets/depthMap/depthAspectsMatch";
import { StageFrame } from "@/components/NodeUI/presets/StageFrame";
import { StageStatus } from "@/components/NodeUI/presets/StageStatus";
import { useHoverResizer } from "@/components/NodeUI/presets/useHoverResizer/useHoverResizer";
import { SegmentedControl } from "@/components/SegmentedControl";
import { Slider } from "@/components/Slider";
import {
  ArrowDownUp,
  ChevronDown,
  Download,
  Pause,
  Play,
  Square,
} from "@/icons";
import { useMotionReduced } from "@/motion";
import { cn } from "@/utils/cn";
import {
  DEPTH_EXPORT_GIF_LONG_SIDE_PX,
  DEPTH_LOOP_MOTION_OPTIONS,
  DEPTH_LOOP_SECONDS,
  DEPTH_PREVIEW_RESIZE_MAX_HEIGHT_CLASS,
  DEPTH_PREVIEW_RESIZE_MAX_HEIGHT_PX,
  DEPTH_PREVIEW_RESIZE_MAX_WIDTH_CLASS,
  DEPTH_PREVIEW_RESIZE_MAX_WIDTH_PX,
  DEPTH_PREVIEW_RESIZE_MIN_HEIGHT_CLASS,
  DEPTH_PREVIEW_RESIZE_MIN_HEIGHT_PX,
  DEPTH_PREVIEW_RESIZE_MIN_WIDTH_CLASS,
  DEPTH_PREVIEW_RESIZE_MIN_WIDTH_PX,
  DEPTH_PREVIEW_SPEED_OPTIONS,
  DEPTH_STAGE_MAX_PX,
  DEPTH_STATUS_DEFAULT_SIZE,
} from "./constants";
import type {
  DepthPreviewNodeProps,
  DepthPreviewStatus,
} from "./DepthPreviewNode.types";
import { DepthStage } from "./DepthStage/DepthStage";
import { useDepthExport } from "./useDepthExport/useDepthExport";
import { depthImageSize } from "./utils/depthImageSize";

/**
 * Presentational node; the host owns inputs, pairing, playback controls and
 * saving an exported loop. The card renders and encodes the loop itself.
 */
export function DepthPreviewNode({
  original,
  depth,
  convention,
  onConventionChange,
  strength,
  onStrengthChange,
  onStrengthCommit,
  speed,
  onSpeedChange,
  playing,
  onPlayingChange,
  motion,
  onMotionChange,
  onExportFile,
  title = "Depth Preview",
  naming,
  lifted,
  originalConnected = Boolean(original),
  depthConnected = Boolean(depth),
  originalSize,
  depthSize,
  inputMessage,
  inputDetail,
  inputTone = "idle",
  resizable = false,
  sized = false,
  onSizeChange,
  onSwapInputs,
  headerActions,
  className,
}: DepthPreviewNodeProps) {
  const [status, setStatus] = useState<DepthPreviewStatus>({
    phase: "loading",
  });
  const reducedMotion = useMotionReduced();
  const { resizer, cardRef } = useHoverResizer({
    maxHeight: DEPTH_PREVIEW_RESIZE_MAX_HEIGHT_PX,
    maxWidth: DEPTH_PREVIEW_RESIZE_MAX_WIDTH_PX,
    minHeight: DEPTH_PREVIEW_RESIZE_MIN_HEIGHT_PX,
    minWidth: DEPTH_PREVIEW_RESIZE_MIN_WIDTH_PX,
    onSizeChange,
    resizable,
  });
  const originalShape = depthImageSize(originalSize, original);
  const depthShape = depthImageSize(depthSize, depth);
  // Known from metadata before either image loads, so a wrong pair is
  // flagged at once instead of after the renderer rejects it.
  const shapeMismatch =
    originalShape !== undefined &&
    depthShape !== undefined &&
    !depthAspectsMatch(
      originalShape.width,
      originalShape.height,
      depthShape.width,
      depthShape.height
    );
  // A missing image is the more urgent fix; the shape warning waits for it.
  const shapeWarning = shapeMismatch && inputTone !== "danger";
  const paired = Boolean(original && depth) && !shapeMismatch;
  const ready = paired && status.phase === "ready";
  const error = paired && status.phase === "error";
  const strengthValue = Number.isFinite(strength)
    ? Math.min(100, Math.max(0, strength))
    : 0;
  const loopSeconds = DEPTH_LOOP_SECONDS[speed];
  const exporter = useDepthExport({
    inputs:
      ready && original && depth
        ? {
            original,
            depth,
            convention,
            strength: strengthValue,
            motion,
            seconds: loopSeconds,
          }
        : null,
    onFile: (file) => onExportFile?.(file),
  });

  return (
    <Node
      className={cn(
        // A hugging card is a fixed width and as tall as its content, with the
        // stage capped. A sized card fills the box React Flow pins on the node
        // element, and the stage takes whatever height is left.
        sized
          ? cn(
              "flex h-full w-full flex-col",
              DEPTH_PREVIEW_RESIZE_MIN_WIDTH_CLASS,
              DEPTH_PREVIEW_RESIZE_MIN_HEIGHT_CLASS,
              DEPTH_PREVIEW_RESIZE_MAX_WIDTH_CLASS,
              DEPTH_PREVIEW_RESIZE_MAX_HEIGHT_CLASS
            )
          : "w-[26rem] max-w-full",
        className
      )}
      lifted={lifted}
      ref={cardRef}
      // The preview is the output: once it draws, the node is `complete`.
      // `ready` would read as "inputs satisfied, nothing produced yet".
      state={error ? "error" : ready ? "complete" : "idle"}
    >
      {resizer}
      <Node.Header>
        <Node.Status
          hint="Connect an original image and its matching depth map."
          label={
            error
              ? "Preview unavailable"
              : ready
                ? "Complete"
                : shapeMismatch
                  ? "Shapes don't match"
                  : "Awaiting paired images"
          }
        />
        {naming ? <Node.Title {...naming} /> : <Node.Title>{title}</Node.Title>}
        <Node.HeaderActions>
          {onSwapInputs ? (
            <Node.Action
              aria-label="Swap image and depth map"
              disabled={!(originalConnected || depthConnected)}
              onClick={onSwapInputs}
              shape="icon"
              title="Swap image and depth map"
            >
              <ArrowDownUp aria-hidden />
            </Node.Action>
          ) : null}
          {headerActions}
        </Node.HeaderActions>
      </Node.Header>
      <Node.Section className={cn("relative min-h-32 p-0", sized && "flex-1")}>
        {original && depth && !shapeMismatch ? (
          <DepthStage
            convention={convention}
            depth={depth}
            key={`${original.src}:${original.pairId}:${depth.src}:${depth.pairId}:${convention}`}
            motion={motion}
            onStatus={setStatus}
            original={original}
            playing={playing}
            size={originalShape ?? depthShape ?? DEPTH_STATUS_DEFAULT_SIZE}
            sized={sized}
            speed={speed}
            strength={strengthValue}
          />
        ) : (
          <StageFrame
            maxHeight={DEPTH_STAGE_MAX_PX}
            panel={
              shapeWarning && originalShape && depthShape ? (
                <StageStatus
                  detail={`Original ${originalShape.width} × ${originalShape.height} · depth map ${depthShape.width} × ${depthShape.height}`}
                  title="Shapes don't match"
                  tone="warning"
                  underConnections
                />
              ) : (
                <StageStatus
                  detail={inputDetail}
                  title={inputMessage ?? "Connect an image and its depth map"}
                  tone={inputTone}
                  underConnections
                />
              )
            }
            size={originalShape ?? depthShape ?? DEPTH_STATUS_DEFAULT_SIZE}
            sized={sized}
          />
        )}
        <Node.ConnectionOverlay active edge="top" reveal="inputs">
          <div className="flex flex-col gap-3.5">
            <Node.Row
              binding="wired"
              handleId="original"
              label="Original image"
              required
              shape="diamond"
              socketState={originalConnected ? "wired" : "idle"}
              subtype="raster"
              wiredValue={
                original?.name ??
                (originalConnected
                  ? "Waiting for image"
                  : "Connect the original image")
              }
            />
            <Node.Row
              binding="wired"
              handleId="depth"
              label="Matching depth map"
              required
              shape="diamond"
              socketState={depthConnected ? "wired" : "idle"}
              subtype="raster"
              wiredValue={
                depth?.name ??
                (depthConnected
                  ? "Waiting for depth map"
                  : "Connect its depth map")
              }
            />
          </div>
        </Node.ConnectionOverlay>
      </Node.Section>
      <AnimatePresence initial={false}>
        {paired && status.phase === "loading" && (
          <ExpandBlock key="loading">
            <Node.Section className="pb-0">
              <p aria-live="polite" className="text-meta text-muted-foreground">
                Preparing depth preview…
              </p>
            </Node.Section>
          </ExpandBlock>
        )}
        {paired && status.phase === "error" && (
          <ExpandBlock key="error">
            <Node.Section className="pb-0">
              <Node.StatusPanel role="status" tone="warning">
                {status.message}
              </Node.StatusPanel>
            </Node.Section>
          </ExpandBlock>
        )}
      </AnimatePresence>
      <Node.Section>
        <DepthEncoding
          convention={convention}
          label="Depth map encoding"
          onChange={onConventionChange}
        />
        <div className="nodrag nokey nopan flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-meta text-muted-foreground">
              Movement strength
            </span>
            <span className="font-mono text-meta tabular-nums">
              {strengthValue}%
            </span>
          </div>
          <Slider
            aria-label="Movement strength"
            disabled={!ready}
            formatValue={(value) => `${value}%`}
            max={100}
            min={0}
            onValueChange={(values) => {
              const value = values[0];
              if (value !== undefined) {
                onStrengthChange(value);
              }
            }}
            onValueCommit={onStrengthCommit}
            step={1}
            value={[strengthValue]}
          />
        </div>
        <fieldset className="nodrag nokey nopan">
          <legend className="mb-2 text-meta text-muted-foreground">Loop</legend>
          <SegmentedControl
            disabled={!ready}
            items={DEPTH_LOOP_MOTION_OPTIONS}
            onValueChange={(value) => {
              const option = DEPTH_LOOP_MOTION_OPTIONS.find(
                (item) => item.value === value
              );
              if (option) {
                onMotionChange(option.value);
              }
            }}
            value={motion}
          />
        </fieldset>
        <fieldset className="nodrag nokey nopan">
          <legend className="mb-2 flex w-full justify-between text-meta text-muted-foreground">
            <span>Loop speed</span>{" "}
            <span className="font-mono tabular-nums">{loopSeconds} s</span>
          </legend>
          {/* Also the export's length, so reduced motion leaves it on. */}
          <SegmentedControl
            disabled={!ready}
            items={DEPTH_PREVIEW_SPEED_OPTIONS}
            onValueChange={(value) => {
              const option = DEPTH_PREVIEW_SPEED_OPTIONS.find(
                (item) => item.value === value
              );
              if (option) {
                onSpeedChange(option.value);
              }
            }}
            value={speed}
          />
        </fieldset>
      </Node.Section>
      <AnimatePresence initial={false}>
        {exporter.error && (
          <ExpandBlock key="export-error">
            <Node.Section className="pt-0">
              <Node.StatusPanel role="status" tone="warning">
                {exporter.error}
              </Node.StatusPanel>
            </Node.Section>
          </ExpandBlock>
        )}
      </AnimatePresence>
      <Node.Footer>
        {onExportFile && exporter.running ? (
          <>
            <span
              aria-live="polite"
              className="text-meta text-muted-foreground tabular-nums"
            >
              {`${exporter.running.format.toUpperCase()} ${Math.round((exporter.running.done / Math.max(1, exporter.running.total)) * 100)}%`}
            </span>
            <Node.Action
              aria-label="Stop export"
              onClick={exporter.stop}
              shape="icon"
              title="Stop export"
            >
              <Square aria-hidden />
            </Node.Action>
          </>
        ) : null}
        {onExportFile && !exporter.running ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Node.Action
                disabled={!ready}
                shape="text"
                title="Relative depth · edge crop"
              >
                <Download aria-hidden />
                Download
                <ChevronDown aria-hidden />
              </Node.Action>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => exporter.start("mp4")}>
                {`MP4 · ${loopSeconds} s loop`}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => exporter.start("gif")}>
                {`GIF · ${DEPTH_EXPORT_GIF_LONG_SIDE_PX} px, ${loopSeconds} s loop`}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
        <Node.Action
          aria-label={
            playing ? "Pause automatic drift" : "Play automatic drift"
          }
          aria-pressed={playing && !reducedMotion}
          disabled={!ready || Boolean(reducedMotion)}
          onClick={() => onPlayingChange(!playing)}
          shape="text"
          title={
            reducedMotion
              ? "Automatic drift is disabled by your reduced motion preference"
              : "Automatic drift"
          }
        >
          {playing && !reducedMotion ? (
            <Pause aria-hidden />
          ) : (
            <Play aria-hidden />
          )}
          {playing && !reducedMotion ? "Pause" : "Play"}
        </Node.Action>
      </Node.Footer>
    </Node>
  );
}
