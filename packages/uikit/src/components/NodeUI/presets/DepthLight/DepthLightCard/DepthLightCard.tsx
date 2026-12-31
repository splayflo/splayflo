import { AnimatePresence } from "motion/react";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { ExpandBlock } from "@/components/ExpandBlock";
import { Node } from "@/components/NodeUI/Node";
import { DEPTH_LIGHT_RANGES } from "@/components/NodeUI/presets/DepthLight/constants";
import type {
  DepthLightKey,
  DepthLightMoment,
  DepthLightPoint,
} from "@/components/NodeUI/presets/DepthLight/DepthLight.types";
import { DepthLightView } from "@/components/NodeUI/presets/DepthLight/DepthLightView/DepthLightView";
import { useDepthLightPlayback } from "@/components/NodeUI/presets/DepthLight/DepthLightView/useDepthLightPlayback";
import { autoLightSettings } from "@/components/NodeUI/presets/DepthLight/utils/autoLightSettings";
import { depthAtPoint } from "@/components/NodeUI/presets/DepthLight/utils/depthAtPoint";
import type { PreparedDepthLight } from "@/components/NodeUI/presets/DepthLight/utils/prepareDepthLight";
import { smoothedDepthField } from "@/components/NodeUI/presets/DepthLight/utils/smoothedDepthField";
import { workedOutLighting } from "@/components/NodeUI/presets/DepthLight/utils/workedOutLighting";
import {
  DEPTH_CONVENTION_LABELS,
  DEPTH_CONVENTION_OPTIONS,
} from "@/components/NodeUI/presets/depthMap/constants";
import { ChoiceSelect } from "@/components/NodeUI/presets/ParallaxScene/ChoiceSelect/ChoiceSelect";
import {
  FRAME_RATE_OPTIONS,
  MOTION_OPTIONS,
  PARALLAX_DURATION_RANGE,
  PARALLAX_FPS_OPTIONS,
  PARALLAX_RAMP_RANGE,
  PLAYS_OPTIONS,
  RESOLUTION_OPTIONS,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import { LabelledSlider } from "@/components/NodeUI/presets/ParallaxScene/LabelledSlider/LabelledSlider";
import { SceneNumberField } from "@/components/NodeUI/presets/ParallaxScene/SceneNumberField/SceneNumberField";
import { useSlideGesture } from "@/components/NodeUI/presets/ParallaxScene/useSlideGesture/useSlideGesture";
import { clipLength } from "@/components/NodeUI/presets/ParallaxScene/utils/clipLength";
import { formatClock } from "@/components/NodeUI/presets/ParallaxScene/utils/formatClock";
import type { StageStatusTone } from "@/components/NodeUI/presets/StageStatus/types";
import { useHoverResizer } from "@/components/NodeUI/presets/useHoverResizer/useHoverResizer";
import { SegmentedControl } from "@/components/SegmentedControl";
import { ArrowDownUp, Pause, Play } from "@/icons";
import { cn } from "@/utils/cn";
import { applyLightingEdit, type LightingEdit } from "./applyLightingEdit";
import {
  DEPTH_LIGHT_DESCRIPTION,
  DEPTH_LIGHT_RESIZE_MAX_HEIGHT_CLASS,
  DEPTH_LIGHT_RESIZE_MAX_HEIGHT_PX,
  DEPTH_LIGHT_RESIZE_MAX_WIDTH_CLASS,
  DEPTH_LIGHT_RESIZE_MAX_WIDTH_PX,
  DEPTH_LIGHT_RESIZE_MIN_HEIGHT_CLASS,
  DEPTH_LIGHT_RESIZE_MIN_HEIGHT_PX,
  DEPTH_LIGHT_RESIZE_MIN_WIDTH_CLASS,
  DEPTH_LIGHT_RESIZE_MIN_WIDTH_PX,
  DEPTH_LIGHT_TEXT,
  DEPTH_LIGHT_VIEW_ITEMS,
} from "./constants";
import type { DepthLightCardProps } from "./DepthLightCard.types";
import { DepthLightDownloadMenu } from "./DepthLightDownloadMenu";
import { DepthLightSection } from "./DepthLightSection";
import { LightKeyControls } from "./LightKeyControls";
import { useDepthLightDownload } from "./useDepthLightDownload";
import { useDepthLightPair } from "./useDepthLightPair";

type View = "original" | "depth" | "lit";

function pick<T extends string>(
  options: readonly { value: T }[],
  value: string
): T | undefined {
  return options.find((option) => option.value === value)?.value;
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-1">
      <legend className="mb-1 text-meta text-muted-foreground">{label}</legend>
      {children}
    </fieldset>
  );
}

/**
 * The Depth Light card: a picture lit by a Start and an End of light, edited
 * on the card. Presentational: the host owns the inputs, the stored lighting
 * and the render; the card loads the pair itself and draws the stage.
 */
export function DepthLightCard({
  title = "Depth Light",
  naming,
  lifted,
  headerActions,
  nodeState,
  statusLabel = "",
  picture,
  depth,
  onSwap,
  inputMessage,
  lighting,
  lightingUnreadable,
  onLightingChange,
  onLightingReset,
  onGestureEnd,
  playing,
  onPlayingChange,
  output,
  frames,
  problem,
  failure,
  render,
  download,
  onPairError,
  readOnly = false,
  resizable = false,
  sized = false,
  onSizeChange,
  className,
}: DepthLightCardProps) {
  const { resizer, cardRef } = useHoverResizer({
    maxHeight: DEPTH_LIGHT_RESIZE_MAX_HEIGHT_PX,
    maxWidth: DEPTH_LIGHT_RESIZE_MAX_WIDTH_PX,
    minHeight: DEPTH_LIGHT_RESIZE_MIN_HEIGHT_PX,
    minWidth: DEPTH_LIGHT_RESIZE_MIN_WIDTH_PX,
    onSizeChange,
    resizable,
  });
  const [moment, setMoment] = useState<DepthLightMoment>("start");
  const [shownMoment, setShownMoment] = useState<DepthLightMoment | null>(
    "start"
  );
  const [view, setView] = useState<View>("lit");
  const [rendererReady, setRendererReady] = useState(false);
  const blocked = inputMessage !== null;
  const loaded = useDepthLightPair(
    blocked ? null : picture.src,
    blocked ? null : depth.src,
    depth.convention
  );
  const { pair } = loaded;
  const [rendererError, setRendererError] = useState<string | null>(null);
  const pairError = loaded.phase === "failed" ? loaded.message : rendererError;
  useEffect(() => {
    onPairError?.(pairError);
  }, [pairError, onPairError]);

  // What the card shows and renders until the first edit stores anything.
  const workedOut = useMemo(
    () =>
      pair
        ? workedOutLighting(autoLightSettings(pair.raw, pair.luminance))
        : null,
    [pair]
  );
  const effective = lighting ?? workedOut;
  // Smoothing the map is slow: it reruns for a new pair or a new smoothing,
  // never for a light moved.
  const smoothing = effective?.scene.smoothing;
  const field = useMemo(
    () =>
      pair && smoothing !== undefined
        ? smoothedDepthField(pair.raw, smoothing)
        : null,
    [pair, smoothing]
  );
  const prepared = useMemo((): PreparedDepthLight | null => {
    if (!(field && effective)) {
      return null;
    }
    return {
      lighting: effective,
      field,
      aimDepths: {
        start: depthAtPoint(field, effective.start.aim),
        end: depthAtPoint(field, effective.end.aim),
      },
    };
  }, [field, effective]);

  const length = effective ? clipLength(effective.video) : 0;
  const duration = effective?.video.duration ?? 0;
  const { time, seek } = useDepthLightPlayback(
    length,
    playing && view === "lit" && rendererReady && prepared !== null
  );
  useLayoutEffect(() => {
    if (shownMoment) {
      seek(shownMoment === "start" ? 0 : duration);
    }
  }, [shownMoment, duration, seek]);
  useEffect(() => {
    if (playing) {
      setShownMoment(null);
    }
  }, [playing]);

  const editable = prepared !== null && !readOnly;
  const slide = useSlideGesture(onGestureEnd);

  const edit = (change: LightingEdit, gesture?: string) => {
    if (effective && editable) {
      onLightingChange(applyLightingEdit(effective, change), { gesture });
    }
  };
  const editKey = (patch: Partial<DepthLightKey>, gesture?: string) =>
    edit({ kind: "key", moment, patch }, gesture);
  const showMoment = (next: DepthLightMoment) => {
    setMoment(next);
    setShownMoment(next);
    seek(next === "start" ? 0 : duration);
    onPlayingChange(false);
  };

  const status: {
    text: string;
    tone: StageStatusTone;
  } | null = inputMessage
    ? { text: inputMessage.text, tone: inputMessage.tone }
    : loaded.phase === "idle"
      ? { text: DEPTH_LIGHT_TEXT.noPair, tone: "idle" }
      : loaded.phase === "loading"
        ? { text: DEPTH_LIGHT_TEXT.preparing, tone: "busy" }
        : loaded.phase === "failed"
          ? { text: loaded.message ?? "", tone: "danger" }
          : null;

  const files = useDepthLightDownload({
    inputs:
      picture.src && depth.src && prepared
        ? {
            pictureSrc: picture.src,
            depthSrc: depth.src,
            convention: depth.convention,
            lighting,
          }
        : null,
    onFile: download.onFile,
  });

  const notice = problem
    ? problem
    : failure
      ? {
          text: `Render failed: ${failure}. Press Render to try again.`,
          tone: "warning" as const,
        }
      : null;
  const stageSize = picture.size ?? depth.size;
  const key = effective?.[moment];

  return (
    <Node
      className={cn(
        // A hugging card is a fixed width and as tall as its content. A
        // sized card fills the box React Flow pins on the node element, and
        // the stage takes whatever height is left.
        sized
          ? cn(
              "flex h-full w-full flex-col",
              DEPTH_LIGHT_RESIZE_MIN_WIDTH_CLASS,
              DEPTH_LIGHT_RESIZE_MIN_HEIGHT_CLASS,
              DEPTH_LIGHT_RESIZE_MAX_WIDTH_CLASS,
              DEPTH_LIGHT_RESIZE_MAX_HEIGHT_CLASS
            )
          : "w-[26rem] max-w-full",
        className
      )}
      lifted={lifted}
      ref={cardRef}
      state={nodeState}
    >
      {resizer}
      <Node.Header>
        <Node.Status hint={DEPTH_LIGHT_DESCRIPTION} label={statusLabel} />
        {naming ? <Node.Title {...naming} /> : <Node.Title>{title}</Node.Title>}
        <Node.HeaderActions>
          {onSwap ? (
            <Node.Action
              aria-label="Swap picture and depth map"
              disabled={!(picture.wired || depth.wired) || readOnly}
              onClick={onSwap}
              shape="icon"
              title="Swap picture and depth map"
            >
              <ArrowDownUp aria-hidden />
            </Node.Action>
          ) : null}
          {headerActions}
        </Node.HeaderActions>
      </Node.Header>

      <Node.Section>
        <Node.Row
          binding="wired"
          handleId={picture.handleId}
          label="Picture"
          required
          shape="diamond"
          socketState={picture.wired ? "wired" : "idle"}
          subtype="raster"
          wiredValue={
            picture.name ??
            (picture.wired ? "Waiting for the picture" : "Connect the picture")
          }
        />
        <Node.Row
          binding="wired"
          handleId={depth.handleId}
          label="Depth map"
          required
          shape="diamond"
          socketState={depth.wired ? "wired" : "idle"}
          subtype="raster"
          wiredValue={
            depth.name ??
            (depth.wired
              ? "Waiting for the depth map"
              : "Connect its depth map")
          }
        />
        <div className="nodrag nokey nopan">
          <ChoiceSelect
            disabled={readOnly}
            label="Encoding"
            onChange={depth.onConventionChange}
            options={DEPTH_CONVENTION_OPTIONS}
            value={depth.convention}
          />
        </div>
        <p className="text-meta text-muted-foreground">
          {DEPTH_CONVENTION_LABELS[depth.convention]}
        </p>
      </Node.Section>

      <Node.Section
        className={cn(
          "border-glass-inset-border border-t",
          sized && "min-h-0 flex-1"
        )}
      >
        <DepthLightView
          depthSrc={depth.src}
          disabled={!editable}
          moment={shownMoment}
          onGestureEnd={onGestureEnd}
          onHandleMove={(
            handle: "light" | "aim",
            point: DepthLightPoint,
            gesture
          ) =>
            editKey(
              handle === "light" ? { light: point } : { aim: point },
              gesture
            )
          }
          onRendererError={setRendererError}
          onRendererReadyChange={setRendererReady}
          pair={pair}
          pictureSrc={picture.src}
          playing={playing}
          prepared={prepared}
          size={stageSize}
          sized={sized}
          status={status}
          time={time}
          view={view}
        />
        <AnimatePresence initial={false}>
          {lightingUnreadable && (
            <ExpandBlock key="unreadable">
              <Node.StatusPanel role="status" tone="warning">
                {DEPTH_LIGHT_TEXT.unreadable}
              </Node.StatusPanel>
            </ExpandBlock>
          )}
          {notice && (
            <ExpandBlock key="notice">
              <Node.StatusPanel role="status" tone={notice.tone}>
                {notice.text}
              </Node.StatusPanel>
            </ExpandBlock>
          )}
          {files.error && (
            <ExpandBlock key="files-error">
              <Node.StatusPanel role="status" tone="warning">
                {files.error}
              </Node.StatusPanel>
            </ExpandBlock>
          )}
        </AnimatePresence>
        <div className="nodrag nokey nopan">
          <SegmentedControl
            items={DEPTH_LIGHT_VIEW_ITEMS}
            onValueChange={(value) => {
              const next = pick(DEPTH_LIGHT_VIEW_ITEMS, value);
              if (next) {
                setView(next);
              }
            }}
            value={view}
          />
        </div>
        <div className="nodrag nokey nopan">
          <LabelledSlider
            disabled={!prepared}
            label="Time"
            onChange={(next) => {
              setShownMoment(null);
              onPlayingChange(false);
              seek(next);
            }}
            range={{ min: 0, max: length || 1, step: 0.01 }}
            readout={`${formatClock(time)} / ${formatClock(length)}`}
            value={time}
            visualScale={{ mode: "full", majorStep: 1, minorStep: 0.25 }}
          />
        </div>
        <div className="nodrag nokey nopan flex items-center gap-1">
          <Node.Action
            aria-pressed={moment === "start"}
            disabled={!prepared}
            onClick={() => showMoment("start")}
            shape="text"
          >
            Start
          </Node.Action>
          <Node.Action
            aria-label={playing ? "Pause" : "Play"}
            disabled={!prepared}
            onClick={() => {
              if (!playing) {
                setShownMoment(null);
              }
              onPlayingChange(!playing);
            }}
            shape="icon"
          >
            {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
          </Node.Action>
          <Node.Action
            aria-pressed={moment === "end"}
            disabled={!prepared}
            onClick={() => showMoment("end")}
            shape="text"
          >
            End
          </Node.Action>
          <SceneNumberField
            className="ml-auto"
            disabled={!editable}
            label="Length"
            onChange={(duration) =>
              edit(
                { kind: "video", patch: { duration } },
                slide.gesture("length")
              )
            }
            onCommit={slide.end}
            range={PARALLAX_DURATION_RANGE}
            step={PARALLAX_DURATION_RANGE.step}
            unit="s"
            value={effective?.video.duration ?? 0}
          />
        </div>
        <AnimatePresence initial={false}>
          {key && (
            <ExpandBlock key="light-key">
              <LightKeyControls
                disabled={!editable}
                onEdit={editKey}
                onGestureEnd={onGestureEnd}
                value={key}
              />
            </ExpandBlock>
          )}
        </AnimatePresence>
        <div className="nodrag nokey nopan flex items-center gap-2">
          <Node.Action
            disabled={!editable}
            onClick={() => {
              if (pair) {
                edit({
                  kind: "auto",
                  moment,
                  auto: autoLightSettings(pair.raw, pair.luminance),
                });
              }
            }}
            shape="text"
          >
            Auto
          </Node.Action>
          <Node.Action
            disabled={readOnly || lighting === null}
            onClick={onLightingReset}
            shape="text"
          >
            Reset
          </Node.Action>
        </div>
        <AnimatePresence initial={false}>
          {effective && (
            <ExpandBlock className="flex flex-col gap-2" key="sections">
              <DepthLightSection title="Scene">
                <LabelledSlider
                  disabled={!editable}
                  label="Scene depth"
                  onChange={(range) =>
                    edit(
                      { kind: "scene", patch: { range } },
                      slide.gesture("range")
                    )
                  }
                  onCommit={slide.end}
                  range={DEPTH_LIGHT_RANGES.range}
                  readout={`×${effective.scene.range}`}
                  value={effective.scene.range}
                />
                <LabelledSlider
                  disabled={!editable}
                  label="Thickness"
                  onChange={(thickness) =>
                    edit(
                      { kind: "scene", patch: { thickness } },
                      slide.gesture("thickness")
                    )
                  }
                  onCommit={slide.end}
                  range={DEPTH_LIGHT_RANGES.thickness}
                  readout={effective.scene.thickness.toFixed(2)}
                  value={effective.scene.thickness}
                />
                <LabelledSlider
                  disabled={!editable}
                  label="Smooth depth %"
                  onChange={(next) =>
                    edit(
                      { kind: "scene", patch: { smoothing: next } },
                      slide.gesture("smoothing")
                    )
                  }
                  onCommit={slide.end}
                  range={DEPTH_LIGHT_RANGES.smoothing}
                  readout={`${effective.scene.smoothing}%`}
                  value={effective.scene.smoothing}
                />
              </DepthLightSection>
              <DepthLightSection title="Video">
                <Field label="Ease">
                  <SegmentedControl
                    disabled={!editable}
                    items={MOTION_OPTIONS}
                    onValueChange={(value) => {
                      const easing = pick(MOTION_OPTIONS, value);
                      if (easing) {
                        edit({ kind: "video", patch: { easing } });
                      }
                    }}
                    value={effective.video.easing}
                  />
                </Field>
                <AnimatePresence initial={false}>
                  {effective.video.easing === "cruise" && (
                    <ExpandBlock key="ease-time">
                      <LabelledSlider
                        disabled={!editable}
                        label="Ease time"
                        onChange={(ramp) =>
                          edit(
                            { kind: "video", patch: { ramp } },
                            slide.gesture("ramp")
                          )
                        }
                        onCommit={slide.end}
                        range={PARALLAX_RAMP_RANGE}
                        readout={`${effective.video.ramp.toFixed(1)} s`}
                        value={effective.video.ramp}
                        visualScale={{
                          mode: "full",
                          majorStep: 1,
                          minorStep: 0.25,
                        }}
                      />
                    </ExpandBlock>
                  )}
                </AnimatePresence>
                <Field label="Plays">
                  <SegmentedControl
                    disabled={!editable}
                    items={PLAYS_OPTIONS}
                    onValueChange={(value) => {
                      const loop = pick(PLAYS_OPTIONS, value);
                      if (loop) {
                        edit({ kind: "video", patch: { loop } });
                      }
                    }}
                    value={effective.video.loop}
                  />
                </Field>
                <Field label="Frame rate">
                  <SegmentedControl
                    disabled={!editable}
                    items={FRAME_RATE_OPTIONS}
                    onValueChange={(value) => {
                      const fps = PARALLAX_FPS_OPTIONS.find(
                        (option) => String(option) === value
                      );
                      if (fps !== undefined) {
                        edit({ kind: "video", patch: { fps } });
                      }
                    }}
                    value={String(effective.video.fps)}
                  />
                </Field>
                <Field label="Resolution">
                  <SegmentedControl
                    disabled={!editable}
                    items={RESOLUTION_OPTIONS}
                    onValueChange={(value) => {
                      const resolution = pick(RESOLUTION_OPTIONS, value);
                      if (resolution) {
                        edit({ kind: "video", patch: { resolution } });
                      }
                    }}
                    value={effective.video.resolution}
                  />
                </Field>
              </DepthLightSection>
            </ExpandBlock>
          )}
        </AnimatePresence>
      </Node.Section>

      <Node.Section>
        <Node.OutputRow
          handleId={output.handleId}
          label="Video"
          shape="diamond"
          socketState={output.wired ? "wired" : "idle"}
          subtype="video"
        />
        <p className="text-meta text-muted-foreground tabular-nums">
          {output.description}
        </p>
        <Node.OutputRow
          handleId={frames.startHandleId}
          label="Start frame"
          shape="diamond"
          socketState={frames.startWired ? "wired" : "idle"}
          subtype="raster"
        />
        <Node.OutputRow
          handleId={frames.endHandleId}
          label="End frame"
          shape="diamond"
          socketState={frames.endWired ? "wired" : "idle"}
          subtype="raster"
        />
        <p className="text-meta text-muted-foreground tabular-nums">
          {frames.description}
        </p>
      </Node.Section>

      <Node.RunFooter
        canRun={render.canRender && !readOnly}
        isRunning={render.rendering}
        leading={
          <DepthLightDownloadMenu
            disabled={!prepared}
            files={files}
            moment={moment}
            mp4Enabled={download.mp4Enabled}
            onMp4={download.onMp4}
          />
        }
        onRun={render.onRender}
        onStop={render.onStop}
        runLabel="Render"
        runningLabel="Rendering…"
      />
    </Node>
  );
}
