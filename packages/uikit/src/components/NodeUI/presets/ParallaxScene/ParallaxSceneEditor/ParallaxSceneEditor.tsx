import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { EditorOverlay, useEditorKeyGuard } from "@/components/EditorOverlay";
import { Label } from "@/components/Label";
import { Node } from "@/components/NodeUI/Node";
import {
  DEPTH_COLOR_OPTIONS,
  DEPTH_ISSUE_TEXT,
  PARALLAX_OUTPUT_SIZES,
  PARALLAX_SCENE_EDITOR_SLOT,
  PINCH_OPTIONS,
  POSITION_LIMIT,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import { SceneStage } from "@/components/NodeUI/presets/ParallaxScene/SceneStage/SceneStage";
import { SceneTopView } from "@/components/NodeUI/presets/ParallaxScene/SceneTopView/SceneTopView";
import { SceneViewPanel } from "@/components/NodeUI/presets/ParallaxScene/SceneViewPanel/SceneViewPanel";
import { useGapCheck } from "@/components/NodeUI/presets/ParallaxScene/useGapCheck/useGapCheck";
import { useGifExport } from "@/components/NodeUI/presets/ParallaxScene/useGifExport/useGifExport";
import { useSceneEditor } from "@/components/NodeUI/presets/ParallaxScene/useSceneEditor/useSceneEditor";
import { useSlideGesture } from "@/components/NodeUI/presets/ParallaxScene/useSlideGesture/useSlideGesture";
import { clamp } from "@/components/NodeUI/presets/ParallaxScene/utils/clamp";
import { keyAt } from "@/components/NodeUI/presets/ParallaxScene/utils/keyAt";
import { placeAt } from "@/components/NodeUI/presets/ParallaxScene/utils/placeAt";
import { recordOf } from "@/components/NodeUI/presets/ParallaxScene/utils/recordOf";
import { resolveAspect } from "@/components/NodeUI/presets/ParallaxScene/utils/resolveAspect";
import { sceneFrame } from "@/components/NodeUI/presets/ParallaxScene/utils/sceneFrame";
import { sceneStatus } from "@/components/NodeUI/presets/ParallaxScene/utils/sceneStatus";
import { sceneWarning } from "@/components/NodeUI/presets/ParallaxScene/utils/sceneWarning";
import { withDepthSpan } from "@/components/NodeUI/presets/ParallaxScene/utils/withDepthSpan";
import { withKey } from "@/components/NodeUI/presets/ParallaxScene/utils/withKey";
import { withPlace } from "@/components/NodeUI/presets/ParallaxScene/utils/withPlace";
import { RadioGroup, RadioGroupItem } from "@/components/RadioGroup";
import { SegmentedControl } from "@/components/SegmentedControl";
import { CameraPanel } from "./CameraPanel";
import { ObjectsPanel } from "./ObjectsPanel";
import type { ParallaxSceneEditorProps } from "./ParallaxSceneEditor.types";
import { ScenePanel } from "./ScenePanel";
import { SceneTimeline } from "./SceneTimeline";
import { VideoPanel } from "./VideoPanel";

const POSITION_RANGE = { min: -POSITION_LIMIT, max: POSITION_LIMIT };

/**
 * Full screen (spec, "The card and full screen"): the stage at the video's
 * shape with every gesture and the size handles, the Lens · Move switch and
 * the timeline; then the Camera, Top view, Scene, Moving things, Depth map
 * and Video panels, and the status, output, Download and Render in the
 * footer. Edits leave through `onEdit` as on the card; keys stay inside, and
 * Cmd+Z goes to this scene's own history through `onHistoryKey`.
 */
export function ParallaxSceneEditor({
  title,
  opening,
  onClose,
  onHistoryKey,
  depth,
  output,
  view,
  settings,
  move,
  problem,
  failure,
  render,
  download,
  playing,
  onPlayingChange,
  onEdit,
  onGestureEnd,
}: ParallaxSceneEditorProps) {
  const loaded = view.phase === "ready" ? view.scene : null;
  // As on the card: no frame while the scene reloads, so the selection stays.
  const frame = useMemo(
    () => (loaded ? sceneFrame(loaded, settings, move) : null),
    [loaded, settings, move]
  );
  const [visible, setVisible] = useState(true);
  const editor = useSceneEditor({
    frame,
    move,
    playing,
    onPlayingChange,
    onEdit,
    onGestureEnd,
    // While a render runs the picture holds still, as the card's does.
    visible: visible && !render.rendering,
    initial: opening,
    fullScreen: true,
  });
  const gap = useGapCheck(frame, move);
  const gif = useGifExport({ frame, move, onFile: download.onFile });
  const top = useSlideGesture(onGestureEnd);
  const rootRef = useRef<HTMLDivElement>(null);
  const colorId = useId();

  const { onKeyDown } = useEditorKeyGuard({
    rootRef,
    slot: PARALLAX_SCENE_EDITOR_SLOT,
    // The selection is let go first; an Escape with nothing to let go closes.
    onKey: (event) =>
      event.key === "Escape" ? editor.deselect() : onHistoryKey(event),
  });

  // Keys reach the picture at once: arrows, Space, + and −.
  useEffect(() => {
    const root = rootRef.current;
    const picture = root?.querySelector(
      '[data-slot="parallax-scene-stage"] canvas'
    );
    if (picture instanceof HTMLElement) {
      picture.focus();
    } else {
      root?.focus();
    }
  }, []);
  const focusPicture = () => {
    const picture = rootRef.current?.querySelector(
      '[data-slot="parallax-scene-stage"] canvas'
    );
    if (picture instanceof HTMLElement) {
      picture.focus();
    }
  };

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
  const { moment } = editor;

  const footer = (
    <>
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-meta text-muted-foreground tabular-nums">
          {output.description}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {gif.progress ? (
          <span
            aria-live="polite"
            className="text-meta text-muted-foreground tabular-nums"
          >
            {`GIF ${Math.round((gif.progress.done / Math.max(1, gif.progress.total)) * 100)}%`}
          </span>
        ) : (
          <Button
            disabled={!frame}
            onClick={gif.start}
            size="xs"
            variant="outline"
          >
            Download GIF
          </Button>
        )}
        <Button
          disabled={!download.mp4Enabled}
          onClick={download.onMp4}
          size="xs"
          variant="outline"
        >
          Download MP4
        </Button>
        {render.rendering ? (
          <Button onClick={render.onStop} size="xs" variant="outline">
            Stop
          </Button>
        ) : (
          <Button disabled={!canRender} onClick={render.onRender} size="xs">
            Render
          </Button>
        )}
      </div>
    </>
  );

  return (
    <EditorOverlay
      dataSlot={PARALLAX_SCENE_EDITOR_SLOT}
      footer={footer}
      onClose={() => onClose(editor.selected?.key ?? null)}
      title={title}
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the editor root is a focusable key sink; useEditorKeyGuard owns its keyboard handling */}
      {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: same key sink */}
      <div
        className="flex min-h-0 flex-1 outline-none"
        data-slot="parallax-scene-editor-root"
        onKeyDown={onKeyDown}
        ref={rootRef}
        tabIndex={-1}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-3 p-4">
          <SceneStage
            editor={editor}
            frame={frame}
            gestures="full"
            handles
            onVisibleChange={setVisible}
            panel={<SceneViewPanel view={view} />}
            playing={playing}
            shape={shape}
            sized
          />
          {/* Under the picture it is about, above the timeline. */}
          {status ? (
            <Node.StatusPanel role="status" tone={status.tone}>
              {status.text}
            </Node.StatusPanel>
          ) : null}
          <div className="flex justify-end">
            <fieldset aria-label="Pinch" className="w-40">
              <SegmentedControl
                items={PINCH_OPTIONS}
                onValueChange={(value) => {
                  const mode = PINCH_OPTIONS.find(
                    (option) => option.value === value
                  );
                  if (mode) {
                    editor.setPinchMode(mode.value);
                  }
                }}
                value={editor.pinchMode}
              />
            </fieldset>
          </div>
          <SceneTimeline
            editor={editor}
            enabled={frame !== null}
            playing={playing}
          />
        </div>
        <aside
          aria-label="Scene settings"
          className="flex w-80 shrink-0 flex-col gap-6 overflow-y-auto border-glass-inset-border border-l p-4"
        >
          <CameraPanel
            frame={frame}
            moment={moment}
            move={move}
            onEdit={onEdit}
            onGestureEnd={onGestureEnd}
          />
          <section aria-label="Top view" className="flex flex-col gap-2">
            <h3 className="font-medium text-xs">Top view</h3>
            {frame ? (
              <SceneTopView
                farthest={move.farthest}
                frame={frame}
                moment={moment}
                nearest={move.nearest}
                onCamera={(place) => {
                  if (!moment) {
                    return;
                  }
                  const key = keyAt(move.camera, moment);
                  onEdit(
                    {
                      kind: "move",
                      move: {
                        ...move,
                        camera: withKey(move.camera, moment, {
                          ...key,
                          x: clamp(place.x, POSITION_RANGE),
                          z: clamp(place.z, POSITION_RANGE),
                        }),
                      },
                    },
                    { gesture: top.gesture("top-camera") }
                  );
                }}
                onFarthest={(farthest) =>
                  onEdit(
                    { kind: "move", move: withDepthSpan(move, { farthest }) },
                    { gesture: top.gesture("top-farthest") }
                  )
                }
                onGestureEnd={top.end}
                onLayerDistance={(key, distance) =>
                  onEdit(
                    { kind: "layer", key, layer: { version: 1, distance } },
                    { gesture: top.gesture(`top-layer-${key}`) }
                  )
                }
                onNearest={(nearest) =>
                  onEdit(
                    { kind: "move", move: withDepthSpan(move, { nearest }) },
                    { gesture: top.gesture("top-nearest") }
                  )
                }
                onObject={(key, place) => {
                  const thing = frame.objects.find((one) => one.key === key);
                  if (!(thing && moment)) {
                    return;
                  }
                  const record = recordOf(thing);
                  const at = placeAt(record, moment);
                  onEdit(
                    {
                      kind: "object",
                      key,
                      object: {
                        version: 1,
                        ...withPlace(record, moment, {
                          x: clamp(place.x, POSITION_RANGE),
                          y: at.y,
                          z: clamp(place.z, POSITION_RANGE),
                        }),
                      },
                    },
                    { gesture: top.gesture(`top-object-${key}`) }
                  );
                }}
                selected={editor.selected?.key ?? null}
              />
            ) : null}
          </section>
          <ScenePanel
            frame={frame}
            move={move}
            onEdit={onEdit}
            onGestureEnd={onGestureEnd}
          />
          <ObjectsPanel
            frame={frame}
            move={move}
            onEdit={onEdit}
            onGestureEnd={onGestureEnd}
            onSelect={(key) => {
              editor.select(key);
              focusPicture();
            }}
            selected={editor.selected?.key ?? null}
          />
          <section aria-label="Depth map" className="flex flex-col gap-2">
            <h3 className="font-medium text-xs">Depth map</h3>
            {depth.wired ? (
              <>
                <p className="truncate text-meta text-muted-foreground">
                  {depth.name}
                </p>
                <RadioGroup
                  aria-label="Colors"
                  className="gap-1.5"
                  onValueChange={(value) => {
                    const option = DEPTH_COLOR_OPTIONS.find(
                      (item) => item.value === value
                    );
                    if (option) {
                      depth.onConventionChange(option.value);
                    }
                  }}
                  value={depth.convention}
                >
                  {DEPTH_COLOR_OPTIONS.map((option) => (
                    <div className="flex items-center gap-2" key={option.value}>
                      <RadioGroupItem
                        id={`${colorId}-${option.value}`}
                        value={option.value}
                      />
                      <Label
                        className="text-xs"
                        htmlFor={`${colorId}-${option.value}`}
                      >
                        {option.label}
                      </Label>
                    </div>
                  ))}
                </RadioGroup>
                {loaded?.depthIssue ? (
                  <p className="text-badge-warning-text text-meta">
                    {DEPTH_ISSUE_TEXT[loaded.depthIssue]}
                  </p>
                ) : null}
              </>
            ) : (
              <p className="text-meta text-muted-foreground">
                Optional: needed to move the camera
              </p>
            )}
          </section>
          <VideoPanel move={move} onEdit={onEdit} onGestureEnd={onGestureEnd} />
        </aside>
      </div>
    </EditorOverlay>
  );
}
