import { AnimatePresence, motion } from "motion/react";
import * as React from "react";
import { Button } from "@/components/Button";
import { IconButton } from "@/components/Button/IconButton";
import { ExpandBlock } from "@/components/ExpandBlock";
import {
  InlineExpand,
  type InlineExpandHandle,
} from "@/components/InlineExpand";
import { StageFrame } from "@/components/NodeUI/presets/StageFrame";
import { StageStatus } from "@/components/NodeUI/presets/StageStatus";
import { Rotate3d } from "@/icons";
import { MOTION_PATTERNS, useMotionReduced } from "@/motion";
import { cn } from "@/utils/cn";
import {
  MODEL_NOTE_TEXT,
  MODEL_STAGE_SIZE,
  MODEL_VIEW_MIN_POP_PX,
} from "./constants";
import { ModelFold } from "./ModelFold";
import type { ModelLiveViewProps } from "./ModelLiveView";
import { ModelOpenFrame } from "./ModelOpenFrame";
import { modelFoldRects } from "./modelFoldRects";
import type {
  ModelLastFrame,
  ModelLook,
  ModelNote,
  ModelPictureFrame,
  ModelRect,
  ModelStageModel,
  ModelView,
} from "./types";

// three and the live view load when the view is first opened, never with the card.
const LazyModelLiveView = React.lazy(() =>
  import("./ModelLiveView").then((module) => ({
    default: module.ModelLiveView,
  }))
);
// Fetched ahead once a card holds a model (which draws its View with three
// anyway), so an open renders the view's layout in its first frame and the
// growing picture can aim at the canvas above its rows.
let loadedLiveView: React.ComponentType<ModelLiveViewProps> | null = null;
const fetchLiveView = () =>
  import("./ModelLiveView").then((module) => {
    loadedLiveView = module.ModelLiveView;
  });

/** Keep a prepared GLB scene interactive when the frame is used offline. */
export async function preloadGlbModelStage() {
  await Promise.all([
    fetchLiveView(),
    import("./renderModelView"),
    import("three/addons/loaders/GLTFLoader.js"),
  ]);
}

export type ModelStageStatus = {
  text: string;
  tone: "muted" | "danger";
  /** Draw again: renders the View once more, at no cost. */
  action?: { label: "Draw again"; onPress: () => void };
};

export type ModelStageProps = {
  /** A guided preview inside the same framed picture. */
  pictureOverlay?: React.ReactNode;
  /**
   * The View picture, fitted whole in a square frame; null while there is
   * none. `frame` says where it was cut from the frame it was drawn in, so
   * the live view grows out of the card with it (left out: it opens without).
   */
  picture: { src: string; alt: string; frame?: ModelPictureFrame } | null;
  /**
   * What the stage says: with no picture, in the frame; with one, on a line
   * under it ("Rendering the view…" while a new View draws).
   */
  status: ModelStageStatus | null;
  /** What the View's file needs said (no normals: shown faceted), on a line under the picture. */
  notes?: readonly ModelNote[];
  /** The model the live view loads; null while there is none, so there is nothing to turn. */
  model: ModelStageModel | null;
  view: ModelView;
  /** The light and shading the live view draws in (the View is drawn in it too); the default look if left out. */
  look?: ModelLook;
  /** The angle once a drag, a wheel burst, a pinch or a reset ends. */
  onViewChange: (view: ModelView) => void;
  /** A light or shading picked in the live view. */
  onLookChange?: (look: ModelLook) => void;
  /** The live view's own Cmd+Z; answers whether the key was handled. */
  onHistoryKey?: (event: KeyboardEvent) => boolean;
  /** The card was resized, so the stage fills the slot. */
  sized?: boolean;
  /** A reader tab, or a run going: nothing turns. */
  disabled?: boolean;
  /** Told when the live view comes out of the card and when it folds back. */
  onOpenChange?: (open: boolean) => void;
};

/** Reports the live view out when it mounts; `InlineExpand` reports it back once it has folded. */
function OutReporter({ onOpenChange }: Pick<ModelStageProps, "onOpenChange">) {
  const latest = React.useRef(onOpenChange);
  latest.current = onOpenChange;
  React.useEffect(() => {
    latest.current?.(true);
  }, []);
  return null;
}

type StagePicture = NonNullable<ModelStageProps["picture"]>;

const POP_MIN_SIZE = { w: MODEL_VIEW_MIN_POP_PX, h: MODEL_VIEW_MIN_POP_PX };

/**
 * Model View's stage: a square frame holding the View picture, with no WebGL
 * running at rest. The picture is part of the card, so a drag on it moves the
 * card; Turn in its corner is the one way in, and pops a live 3D view out of
 * the card in place (`InlineExpand`, so opening another folds this one
 * back); its Close, pressing outside or Escape folds it back. The picture
 * stays on the card under the live view and changes only once the next one
 * has loaded, so folding back and redrawing never flash an empty frame. At most one live view holds
 * a WebGL context, and only while it is out.
 */
export function ModelStage({
  pictureOverlay,
  picture,
  status,
  notes = [],
  model,
  view,
  look,
  onViewChange,
  onLookChange,
  onHistoryKey,
  sized = false,
  disabled = false,
  onOpenChange,
}: ModelStageProps) {
  const pop = React.useRef<InlineExpandHandle>(null);
  const reduced = useMotionReduced();
  // The model going away (its version deleted) folds the live view back.
  React.useEffect(() => {
    if (model === null) {
      pop.current?.close();
    }
  }, [model]);
  const turnable = model !== null && !disabled;
  // The picture the view grows out of the card with, and where it starts.
  const [opening, setOpening] = React.useState<{
    src: string;
    frame: ModelPictureFrame;
    from: ModelRect;
  } | null>(null);
  const dropOpening = React.useCallback(() => setOpening(null), []);
  const liveView =
    React.useRef<React.ComponentType<ModelLiveViewProps>>(LazyModelLiveView);
  React.useEffect(() => {
    if (model !== null) {
      fetchLiveView().catch(() => undefined);
    }
  }, [model]);
  const open = () => {
    if (!turnable) {
      return;
    }
    // Loaded ahead, the view renders its layout in the first frame; chosen
    // once per open, so it never mounts twice.
    liveView.current = loadedLiveView ?? LazyModelLiveView;
    setOpening(openingPicture());
    pop.current?.open();
  };
  // Only a picture of the angle the view opens at: a View that is current,
  // or the last frame standing in for one. Fitted in the card's picture box
  // as the card shows it, in shares of the stage.
  const openingPicture = () => {
    const stage = surface.current;
    const box = stage
      ?.querySelector('[data-slot="stage-frame-box"]')
      ?.getBoundingClientRect();
    const stageRect = stage?.getBoundingClientRect();
    const frame = base?.frame;
    if (
      base === null ||
      frame === undefined ||
      !(standInStays || status === null) ||
      !(box && stageRect) ||
      stageRect.width === 0 ||
      stageRect.height === 0
    ) {
      return null;
    }
    const aspect = (frame.crop.width * frame.aspect) / frame.crop.height;
    const height = Math.min(box.height, box.width / aspect);
    const width = height * aspect;
    const left = box.left - stageRect.left + (box.width - width) / 2;
    const top = box.top - stageRect.top + (box.height - height) / 2;
    return {
      src: base.src,
      frame,
      from: {
        left: (left / stageRect.width) * 100,
        top: (top / stageRect.height) * 100,
        width: (width / stageRect.width) * 100,
        height: (height / stageRect.height) * 100,
      },
    };
  };
  const close = () => pop.current?.close();
  // The live view's last frame, taken as it folds back: the shell folds with
  // it, and the card shows it, standing in for the View of the angle the hand
  // left, until that View has drawn (a redraw takes a while), so neither the
  // fold nor the card ever shows an empty frame or the angle before.
  const lastFrame = React.useRef<
    (() => (ModelLastFrame & { area: ModelRect }) | null) | null
  >(null);
  const surface = React.useRef<HTMLDivElement>(null);
  const [standIn, setStandIn] = React.useState<{
    picture: StagePicture;
    /** The View on the card when the fold began: the one still to be replaced. */
    replaces: string | null;
  } | null>(null);
  // What the shell folds with, whether or not the card needs it after.
  const [fold, setFold] = React.useState<{
    frame: HTMLCanvasElement;
    from: ModelRect;
    to: ModelRect;
  } | null>(null);
  const takeLastFrame = () => {
    setOpening(null);
    const drawn = lastFrame.current?.() ?? null;
    const stage = surface.current;
    const box = stage
      ?.querySelector('[data-slot="stage-frame-box"]')
      ?.getBoundingClientRect();
    const stageRect = stage?.getBoundingClientRect();
    if (drawn === null) {
      setFold(null);
      setStandIn(null);
      return;
    }
    // The fold needs the card's picture box on screen; the stand-in does not.
    setFold(
      box && stageRect && stageRect.width > 0 && stageRect.height > 0
        ? {
            frame: drawn.frame,
            ...modelFoldRects({
              area: drawn.area,
              frame: drawn.frame,
              crop: drawn.crop,
              box: {
                left: box.left - stageRect.left,
                top: box.top - stageRect.top,
                width: box.width,
                height: box.height,
              },
              surface: stageRect,
            }),
          }
        : null
    );
    // Only while the card's View is out of date (the stage says it is being
    // drawn): a View already of this angle needs nothing standing in for it.
    setStandIn(
      status === null
        ? null
        : {
            picture: {
              src: drawn.picture,
              alt: picture?.alt ?? "",
              frame: {
                aspect: drawn.frame.width / drawn.frame.height,
                crop: {
                  left: drawn.crop.left / drawn.frame.width,
                  top: drawn.crop.top / drawn.frame.height,
                  width: drawn.crop.width / drawn.frame.width,
                  height: drawn.crop.height / drawn.frame.height,
                },
              },
            },
            replaces: picture?.src ?? null,
          }
    );
  };

  // The picture on the card. A new one takes its place only once it has
  // loaded, and a redraw that leaves none for a moment keeps the last, so the
  // frame never shows empty between two angles; it goes with the model.
  const [shown, setShown] = React.useState<StagePicture | null>(picture);
  if (shown === null && picture !== null) {
    setShown(picture);
  } else if (shown !== null && picture === null && model === null) {
    setShown(null);
  }
  // The stand-in stays until a new View has loaded in its place, as any new
  // picture does, or the model goes. Not when the stage stops reporting work:
  // the new View's key is written a moment before its picture can be shown.
  const standInStays = standIn !== null && model !== null;
  if (standIn !== null && !standInStays) {
    setStandIn(null);
  }
  const base = standInStays ? standIn.picture : shown;
  const incoming =
    picture !== null &&
    base !== null &&
    picture.src !== base.src &&
    !(standInStays && picture.src === standIn.replaces)
      ? picture
      : null;
  const layers = [base, incoming].filter(
    (layer): layer is StagePicture => layer !== null
  );
  // Words while a picture shows: over it when they only report work, so the
  // card keeps its height; on a line under it when they need a button or warn.
  const overPicture =
    base !== null &&
    status !== null &&
    status.tone === "muted" &&
    status.action === undefined;
  const underPicture =
    status !== null &&
    !overPicture &&
    (status.action !== undefined || base !== null);

  return (
    <div className="flex flex-col" data-slot="model-stage">
      <div
        className="relative rounded-b-node bg-glass-inset-bg"
        data-slot="model-stage-surface"
        ref={surface}
      >
        <StageFrame
          bare
          panel={
            base === null ? (
              <StageStatus
                title={status?.text ?? ""}
                tone={status?.tone === "danger" ? "danger" : "idle"}
              />
            ) : undefined
          }
          size={MODEL_STAGE_SIZE}
          sized={sized}
        >
          {layers.map((layer) => {
            const loading = layer === incoming;
            const settle = () => {
              setShown(layer);
              setStandIn(null);
            };
            return (
              // biome-ignore lint/correctness/useImageSize: the picture's size is the stage's, set by the frame
              <img
                alt={loading ? "" : layer.alt}
                aria-hidden={loading ? true : undefined}
                className={cn(
                  "absolute inset-0 size-full object-contain",
                  loading && "opacity-0"
                )}
                draggable={false}
                key={layer.src}
                onError={loading ? settle : undefined}
                onLoad={loading ? settle : undefined}
                src={layer.src}
              />
            );
          })}
          {pictureOverlay}
        </StageFrame>
        {/* The live view pops out of a layer over the picture, so the picture
            stays on the card the whole time and never mounts again. */}
        <InlineExpand
          className="pointer-events-none absolute inset-0"
          disabled={!turnable}
          fitViewport
          handle={pop}
          holdOnClose
          manual
          onCollapse={takeLastFrame}
          onCollapseEnd={() => {
            setFold(null);
            onOpenChange?.(false);
          }}
          popMinSize={POP_MIN_SIZE}
        >
          {({ popped, closing, settled, targetSize }) => {
            if (closing) {
              return fold === null ? null : (
                <ModelFold frame={fold.frame} from={fold.from} to={fold.to} />
              );
            }
            const LiveView = liveView.current;
            return popped && model !== null ? (
              <>
                <OutReporter onOpenChange={onOpenChange} />
                <React.Suspense fallback={null}>
                  {/* Started once the shell has grown: creating its WebGL
                      context and reading the file would stutter the growth. */}
                  <LiveView
                    active={settled}
                    lastFrame={lastFrame}
                    look={look}
                    model={model}
                    onClose={close}
                    onFirstFrame={dropOpening}
                    onHistoryKey={onHistoryKey}
                    onLookChange={onLookChange}
                    onViewChange={onViewChange}
                    quiet={opening !== null}
                    view={view}
                  />
                </React.Suspense>
                {opening && (
                  <ModelOpenFrame
                    frame={opening.frame}
                    from={opening.from}
                    src={opening.src}
                    targetSize={targetSize}
                  />
                )}
              </>
            ) : null;
          }}
        </InlineExpand>
        <AnimatePresence initial={false}>
          {overPicture && (
            <motion.p
              {...MOTION_PATTERNS.popover}
              aria-live="polite"
              className="pointer-events-none absolute bottom-4 left-4 rounded-md bg-glass-bg/92 px-1.5 py-0.5 text-meta text-muted-foreground"
              initial={reduced ? false : MOTION_PATTERNS.popover.initial}
              key="working"
            >
              {status.text}
            </motion.p>
          )}
        </AnimatePresence>
        <AnimatePresence initial={false}>
          {model !== null && (
            <motion.div
              key="turn"
              {...MOTION_PATTERNS.popover}
              className="nodrag nokey nopan absolute top-4 right-4 z-10"
              data-slot="model-turn"
              initial={reduced ? false : MOTION_PATTERNS.popover.initial}
            >
              <IconButton
                className="rounded-field bg-node-surface-opaque/90 text-muted-foreground backdrop-blur-md"
                disabled={disabled}
                icon={Rotate3d}
                label="Turn"
                onClick={open}
                size="md"
                variant="ghost"
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <AnimatePresence initial={false}>
        {underPicture && (
          <ExpandBlock
            className="flex items-center justify-between gap-2 p-4"
            key="status"
          >
            {base !== null && (
              <p
                aria-live="polite"
                className={cn(
                  "text-meta",
                  status.tone === "danger"
                    ? "text-badge-danger-text"
                    : "text-muted-foreground"
                )}
              >
                {status.text}
              </p>
            )}
            {status.action && (
              <Button
                className="nodrag nopan"
                onClick={status.action.onPress}
                size="xs"
                variant="outline"
              >
                {status.action.label}
              </Button>
            )}
          </ExpandBlock>
        )}
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {/* One block per note, so a note joining another (Wire on a file
            with no normals) grows the card as the first one did. */}
        {base !== null &&
          notes.map((note) => (
            <ExpandBlock className="px-4 py-1.5" key={note}>
              <p
                className="text-meta text-muted-foreground"
                data-slot="model-note"
              >
                {MODEL_NOTE_TEXT[note]}
              </p>
            </ExpandBlock>
          ))}
      </AnimatePresence>
    </div>
  );
}
