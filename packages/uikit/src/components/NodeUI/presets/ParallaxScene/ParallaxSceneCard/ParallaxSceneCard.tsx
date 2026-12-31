import { AnimatePresence, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Node } from "@/components/NodeUI/Node";
import { ChoiceSelect } from "@/components/NodeUI/presets/ParallaxScene/ChoiceSelect/ChoiceSelect";
import {
  DEPTH_COLOR_OPTIONS,
  DISTANCE_RANGE,
  EMPTY_SCENE_TEXT,
  LENS_ZOOM_RANGE,
  PARALLAX_DURATION_RANGE,
  PARALLAX_OUTPUT_SIZES,
  SCENE_DESCRIPTION,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import { LabelledSlider } from "@/components/NodeUI/presets/ParallaxScene/LabelledSlider/LabelledSlider";
import type { SceneOpening } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { ParallaxSceneEditor } from "@/components/NodeUI/presets/ParallaxScene/ParallaxSceneEditor/ParallaxSceneEditor";
import { SceneNumberField } from "@/components/NodeUI/presets/ParallaxScene/SceneNumberField/SceneNumberField";
import { SceneStage } from "@/components/NodeUI/presets/ParallaxScene/SceneStage/SceneStage";
import { SceneViewPanel } from "@/components/NodeUI/presets/ParallaxScene/SceneViewPanel/SceneViewPanel";
import { useGapCheck } from "@/components/NodeUI/presets/ParallaxScene/useGapCheck/useGapCheck";
import { useGifExport } from "@/components/NodeUI/presets/ParallaxScene/useGifExport/useGifExport";
import { useSceneEditor } from "@/components/NodeUI/presets/ParallaxScene/useSceneEditor/useSceneEditor";
import { formatMeters } from "@/components/NodeUI/presets/ParallaxScene/utils/formatMeters";
import { frameSoftness } from "@/components/NodeUI/presets/ParallaxScene/utils/frameSoftness";
import { resolveAspect } from "@/components/NodeUI/presets/ParallaxScene/utils/resolveAspect";
import { sceneFrame } from "@/components/NodeUI/presets/ParallaxScene/utils/sceneFrame";
import { sceneStatus } from "@/components/NodeUI/presets/ParallaxScene/utils/sceneStatus";
import { sceneWarning } from "@/components/NodeUI/presets/ParallaxScene/utils/sceneWarning";
import { Maximize2, Pause, Play } from "@/icons";
import { cn } from "@/utils/cn";
import { DownloadMenu } from "./DownloadMenu";
import type { ParallaxSceneCardProps } from "./ParallaxSceneCard.types";

/** The compact card: the host owns the inputs, the settings and the render; the card owns the picture. */
export function ParallaxSceneCard({
  title = "Parallax Scene",
  naming,
  lifted,
  headerActions,
  nodeState,
  statusLabel = "",
  scene,
  objects,
  depth,
  output,
  frames,
  view,
  settings,
  move,
  problem,
  failure,
  render,
  download,
  playing,
  onPlayingChange,
  onAutoPlay,
  onEdit,
  onGestureEnd,
  fullScreen,
  className,
}: ParallaxSceneCardProps) {
  const loaded = view.phase === "ready" ? view.scene : null;
  // While the scene reloads there is no frame, never one that leaves out a
  // thing still wired: the editor lets go only of a thing a loaded frame
  // lacks, so the selection outlives a new wire or a depth map.
  const frame = useMemo(
    () => (loaded ? sceneFrame(loaded, settings, move) : null),
    [loaded, settings, move]
  );
  const [visible, setVisible] = useState(false);
  const [opening, setOpening] = useState<SceneOpening | null>(null);
  const reduced = useReducedMotion() ?? false;
  const editor = useSceneEditor({
    frame,
    move,
    playing,
    onPlayingChange,
    onEdit,
    onGestureEnd,
    // Behind full screen, and while a render runs, the card's picture holds
    // still: each frame it draws is a frame the render waits for.
    visible: visible && opening === null && !render.rendering,
  });
  // Full screen checks the same scene itself; the card checks again on close.
  const gap = useGapCheck(opening === null ? frame : null, move);
  const gif = useGifExport({ frame, move, onFile: download.onFile });

  const canAutoPlay = visible && frame !== null && !reduced;
  // Held in a ref so a host passing a new function each render cannot restart a paused card.
  const autoPlay = useRef(onAutoPlay);
  useLayoutEffect(() => {
    autoPlay.current = onAutoPlay;
  });
  // Asked once per card: a scene that loads again (a reorder, a new role, a
  // depth map) must not start playback under the moment being edited.
  const askedToPlay = useRef(false);
  useEffect(() => {
    if (canAutoPlay && !askedToPlay.current) {
      askedToPlay.current = true;
      autoPlay.current?.();
    }
  }, [canAutoPlay]);

  const warning =
    loaded && frame
      ? sceneWarning({ scene: loaded, frame, gap, timing: move })
      : null;
  const status = sceneStatus({
    problem,
    warning: warning?.text ?? null,
    failure,
    gifError: gif.error,
  });
  const canRender = render.canRender && !warning?.blocksRender;

  const shape =
    frame?.view.output ??
    PARALLAX_OUTPUT_SIZES[resolveAspect(move.aspect, null)][move.resolution];

  const { slider, moment } = editor;
  const softness =
    frame && moment ? frameSoftness(frame, frame.camera[moment]) : 0;

  return (
    <Node className={cn("w-72", className)} lifted={lifted} state={nodeState}>
      <Node.Header>
        <Node.Status hint={SCENE_DESCRIPTION} label={statusLabel} />
        {naming ? <Node.Title {...naming} /> : <Node.Title>{title}</Node.Title>}
        <Node.HeaderActions>
          {fullScreen ? (
            <Node.Action
              aria-label="Full screen"
              disabled={!frame}
              onClick={() =>
                setOpening({
                  moment: editor.moment,
                  time: editor.time,
                  selected: editor.selected?.key ?? null,
                })
              }
              shape="icon"
            >
              <Maximize2 aria-hidden />
            </Node.Action>
          ) : null}
          {headerActions}
        </Node.HeaderActions>
      </Node.Header>

      <Node.Section>
        <Node.Row
          binding="fanin"
          emptyHint={EMPTY_SCENE_TEXT}
          faninInputs={scene.rows}
          faninLocked={scene.locked}
          faninSummary={
            scene.rows.length > 0
              ? `${scene.rows.length} · nearest first`
              : undefined
          }
          handleId={scene.handleId}
          label="Scene"
          onFaninDetach={scene.onDetach}
          onFaninReorder={scene.onReorder}
          required
          shape="diamond"
          socketState={scene.rows.length > 0 ? "wired" : "idle"}
          subtype="raster"
          wiredCount={scene.rows.length}
        />
        <Node.Row
          binding="wired"
          handleId={depth.handleId}
          label="Depth map"
          shape="diamond"
          socketState={depth.wired ? "wired" : "idle"}
          subtype="raster"
          wiredValue={depth.name ?? "Optional: needed to move the camera"}
        />
        {depth.wired ? (
          <div className="nodrag nokey nopan">
            <ChoiceSelect
              label="Colors"
              onChange={depth.onConventionChange}
              options={DEPTH_COLOR_OPTIONS}
              value={depth.convention}
            />
          </div>
        ) : null}
        <Node.Row
          binding="fanin"
          faninInputs={objects.rows}
          faninLocked={objects.locked}
          handleId={objects.handleId}
          label="Moving things"
          onFaninDetach={objects.onDetach}
          shape="diamond"
          socketState={objects.rows.length > 0 ? "wired" : "idle"}
          subtype="raster"
          wiredCount={objects.rows.length}
        />
      </Node.Section>

      <Node.Section className="border-glass-inset-border border-t">
        <SceneStage
          editor={editor}
          frame={frame}
          gestures="card"
          marks
          onVisibleChange={setVisible}
          panel={<SceneViewPanel view={view} />}
          playing={playing}
          shape={shape}
        />
        {/* Under the picture it is about, above the timeline, as in full screen. */}
        {status ? (
          <Node.StatusPanel role="status" tone={status.tone}>
            {status.text}
          </Node.StatusPanel>
        ) : null}
        <div className="nodrag nokey nopan flex items-center gap-1">
          <Node.Action
            aria-pressed={editor.moment === "start"}
            disabled={!frame}
            onClick={() => editor.showMoment("start")}
            shape="text"
          >
            Start
          </Node.Action>
          <Node.Action
            aria-label={playing ? "Pause" : "Play"}
            disabled={!frame}
            onClick={playing ? editor.pause : editor.play}
            shape="icon"
          >
            {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
          </Node.Action>
          <Node.Action
            aria-pressed={editor.moment === "end"}
            disabled={!frame}
            onClick={() => editor.showMoment("end")}
            shape="text"
          >
            End
          </Node.Action>
          <SceneNumberField
            className="ml-auto"
            label="Length"
            onChange={(duration) =>
              onEdit(
                { kind: "move", move: { ...move, duration } },
                { gesture: "length" }
              )
            }
            onCommit={onGestureEnd}
            range={PARALLAX_DURATION_RANGE}
            step={PARALLAX_DURATION_RANGE.step}
            unit="s"
            value={move.duration}
          />
        </div>
        {slider?.kind === "lens" ? (
          <div className="nodrag nokey nopan">
            <LabelledSlider
              label="Lens"
              mark={softness > 0 ? slider.value / softness : undefined}
              onChange={editor.setSlider}
              onCommit={editor.commitSlider}
              range={{
                min: LENS_ZOOM_RANGE.min * move.paintingLens,
                max: LENS_ZOOM_RANGE.max * move.paintingLens,
                step: 1,
              }}
              readout={`${Math.round(slider.value)} mm`}
              // Lenses from 10 mm to 600 mm: by ratio, so 20 mm to 50 mm is not a sliver.
              scale="log"
              value={slider.value}
            />
          </div>
        ) : null}
        {slider?.kind === "distance" ? (
          <div className="nodrag nokey nopan">
            <LabelledSlider
              label="Distance"
              onChange={editor.setSlider}
              onCommit={editor.commitSlider}
              range={{ ...DISTANCE_RANGE, step: 0.1 }}
              readout={formatMeters(slider.value)}
              scale="log"
              value={slider.value}
            />
          </div>
        ) : null}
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
        canRun={canRender}
        isRunning={render.rendering}
        leading={
          <DownloadMenu
            disabled={!frame}
            gifProgress={gif.progress}
            mp4Enabled={download.mp4Enabled}
            onGif={gif.start}
            onMp4={download.onMp4}
          />
        }
        onRun={render.onRender}
        onStop={render.onStop}
        runLabel="Render"
        runningLabel="Rendering…"
      />

      <AnimatePresence>
        {fullScreen && opening ? (
          <ParallaxSceneEditor
            depth={depth}
            download={download}
            failure={failure}
            key="editor"
            move={move}
            onClose={(selected) => {
              // Full screen's selection comes back with it, as the card's went in.
              editor.adoptSelection(selected);
              setOpening(null);
            }}
            onEdit={onEdit}
            onGestureEnd={onGestureEnd}
            onHistoryKey={fullScreen.onHistoryKey}
            onPlayingChange={onPlayingChange}
            opening={opening}
            output={output}
            playing={playing}
            problem={problem}
            render={render}
            settings={settings}
            title={naming?.name ? naming.name : title}
            view={view}
          />
        ) : null}
      </AnimatePresence>
    </Node>
  );
}
