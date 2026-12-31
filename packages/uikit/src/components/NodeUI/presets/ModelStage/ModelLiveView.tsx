import {
  AnimatePresence,
  type MotionProps,
  motion,
  useIsPresent,
} from "motion/react";
import * as React from "react";
import { flushSync } from "react-dom";
import { IconButton } from "@/components/Button/IconButton";
import { SegmentedControl } from "@/components/SegmentedControl";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/Tooltip";
import {
  Eclipse,
  Grid3x3,
  type IconComponent,
  Minimize2,
  Mountain,
} from "@/icons";
import { MOTION_PATTERNS, useMotionReduced } from "@/motion";
import { cn } from "@/utils/cn";
import {
  DEFAULT_MODEL_LOOK,
  MODEL_LIGHT_CHOICES,
  MODEL_NOTE_TEXT,
  MODEL_SHADING_CHOICES,
} from "./constants";
import { ModelAxisGizmo } from "./ModelAxisGizmo";
import { modelViewReadout } from "./modelViewReadout";
import { sameModelView } from "./sameModelView";
import type {
  ModelLastFrame,
  ModelLook,
  ModelRect,
  ModelStageModel,
  ModelView,
} from "./types";
import { useModelLiveView } from "./useModelLiveView";

export type ModelLiveViewProps = {
  model: ModelStageModel;
  view: ModelView;
  /** The light and shading the model is drawn in; the default look if left out. */
  look?: ModelLook;
  /** The angle once a gesture ends. */
  onViewChange: (view: ModelView) => void;
  /** A light or shading picked under the view: one call per press. */
  onLookChange?: (look: ModelLook) => void;
  /**
   * Gives a key to the view's own history (Cmd+Z, Shift+Cmd+Z, Cmd+Y) and
   * answers whether it was handled; a handled key is consumed so the canvas
   * behind never undoes.
   */
  onHistoryKey?: (event: KeyboardEvent) => boolean;
  /** Close, in the corner where Turn opened it: folds the view back into the card. */
  onClose?: () => void;
  /**
   * Filled, while the view is open, with what draws its last frame
   * (`ModelLastFrame`) and where the canvas sits in the view (`area`, shares
   * of it): the stage takes it as the view folds back, so the fold carries
   * the model and the card shows this angle until its View draws.
   */
  lastFrame?: {
    current: (() => (ModelLastFrame & { area: ModelRect }) | null) | null;
  };
  /** Off while the view grows out of the card: nothing heavy starts (`useModelLiveView`). */
  active?: boolean;
  /** Told once the model has been drawn for the first time. */
  onFirstFrame?: () => void;
  /** A picture of the model stands in over the view: "Loading the model…" is not said. */
  quiet?: boolean;
};

/**
 * The live 3D view that pops out of the card: a canvas filling its shell, with
 * the instruments that say it is 3D around the model: the floor grid (drawn
 * in the scene, on until Grid above the gizmo turns it off), the angle's readout (top left, with the notes about the file
 * under it), Close (top right, where Turn sits
 * on the card), the hint (bottom left) and the axis gizmo (bottom right).
 * Under the canvas, Light and Shading pick the look the model is drawn in,
 * here and in the View; a preset's own options sit at the view's left edge
 * only while it is picked (Clay's Cavity and Occlusion). It follows the angle it is given only after its own Undo or Redo (the angle the
 * canvas history came to); any other change to `view` while it is open, such as
 * another device's, leaves the camera where the hand put it.
 */
export function ModelLiveView({
  model,
  view,
  look = DEFAULT_MODEL_LOOK,
  onViewChange,
  onLookChange,
  onHistoryKey,
  onClose,
  lastFrame,
  active = true,
  onFirstFrame,
  quiet = false,
}: ModelLiveViewProps) {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  // Under reduced motion a line that mounts while the view is open starts at rest.
  const reduced = useMotionReduced();
  const popover = {
    ...MOTION_PATTERNS.popover,
    initial: reduced ? false : MOTION_PATTERNS.popover.initial,
  };
  const [dragging, setDragging] = React.useState(false);
  const [earlyOrbit, setEarlyOrbit] = React.useState(false);
  // A viewing aid, never in the View: on each time the view opens.
  const [gridShown, setGridShown] = React.useState(true);
  // Set by a history key this view handled; the next change of `view` is its own.
  const followNext = React.useRef(false);
  const [followedView, setFollowedView] = React.useState<ModelView | null>(
    null
  );
  const lastSeen = React.useRef(view);
  if (lastSeen.current !== view) {
    lastSeen.current = view;
    if (followNext.current) {
      followNext.current = false;
      setFollowedView(view);
    }
  }
  // The angle on screen, for the readout and the gizmo; the hook reports it as it draws.
  const [onScreen, setOnScreen] = React.useState(view);
  const followCamera = React.useCallback((next: ModelView) => {
    setOnScreen((shown) => (sameModelView(shown, next) ? shown : next));
  }, []);
  const {
    loading,
    error,
    notes,
    moveTo,
    lastFrame: drawLastFrame,
  } = useModelLiveView({
    canvas,
    model,
    view,
    look,
    floorShown: gridShown,
    active: active || earlyOrbit,
    onFirstFrame,
    onViewChange,
    onDragging: setDragging,
    followedView,
    onCameraView: followCamera,
  });
  const readout = modelViewReadout(onScreen);
  const root = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!lastFrame) {
      return;
    }
    lastFrame.current = () => {
      const drawn = drawLastFrame();
      const view = root.current?.getBoundingClientRect();
      const shown = canvas.current?.getBoundingClientRect();
      if (!(drawn && view && shown) || view.width === 0 || view.height === 0) {
        return null;
      }
      return {
        ...drawn,
        area: {
          left: (shown.left - view.left) / view.width,
          top: (shown.top - view.top) / view.height,
          width: shown.width / view.width,
          height: shown.height / view.height,
        },
      };
    };
    return () => {
      lastFrame.current = null;
    };
  }, [lastFrame, drawLastFrame]);

  return (
    // biome-ignore lint/a11y/noNoninteractiveElementInteractions: the view only gives its keys to the history
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would bring its own border and legend
    <div
      className="flex size-full flex-col rounded-media bg-glass-inset-bg"
      data-slot="model-live-view"
      onKeyDown={(event) => {
        if (onHistoryKey?.(event.nativeEvent)) {
          followNext.current = true;
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      ref={root}
      role="group"
    >
      <div className="relative min-h-0 flex-1">
        <canvas
          aria-label="3D model"
          className="nodrag nopan nokey block size-full touch-none rounded-media outline-none"
          data-draggable=""
          data-dragging={dragging ? "" : undefined}
          onPointerDownCapture={() => {
            if (!(active || earlyOrbit)) {
              // Install OrbitControls before this press reaches the canvas,
              // even while its shell is still expanding.
              flushSync(() => setEarlyOrbit(true));
            }
          }}
          ref={canvas}
          tabIndex={0}
        />
        <AnimatePresence initial={false}>
          {error === null && (
            <motion.div
              {...popover}
              className="pointer-events-none absolute inset-2"
              key="instruments"
            >
              <div className="absolute top-0 left-0 flex flex-col items-start gap-1">
                <p className="rounded-md bg-glass-bg/80 px-2 py-1 text-[0.625rem] text-muted-foreground leading-snug">
                  <span className="block font-medium text-foreground">
                    {readout.name}
                  </span>
                  <span className="block font-mono tabular-nums">
                    {readout.numbers}
                  </span>
                </p>
                <AnimatePresence initial={false}>
                  {notes.map((note) => (
                    <motion.p
                      {...popover}
                      className="rounded-md bg-glass-bg/80 px-2 py-1 text-[0.625rem] text-muted-foreground leading-snug"
                      data-slot="model-note"
                      key={note}
                    >
                      {MODEL_NOTE_TEXT[note]}
                    </motion.p>
                  ))}
                </AnimatePresence>
              </div>
              {/* A preset's own options sit in the view, shown only while it is picked. */}
              <div className="absolute inset-y-0 left-0 flex items-center">
                <AnimatePresence initial={false}>
                  {onLookChange && look.shading === "clay" && (
                    <PresetOptions key="clay" motionProps={popover}>
                      <OptionToggle
                        icon={Mountain}
                        label="Cavity"
                        onPress={() =>
                          onLookChange({ ...look, cavity: !look.cavity })
                        }
                        pressed={look.cavity}
                      />
                      <OptionToggle
                        icon={Eclipse}
                        label="Occlusion"
                        onPress={() =>
                          onLookChange({ ...look, occlusion: !look.occlusion })
                        }
                        pressed={look.occlusion}
                      />
                    </PresetOptions>
                  )}
                </AnimatePresence>
              </div>
              <div className="pointer-events-auto absolute right-0 bottom-0 flex flex-col items-center gap-2">
                <IconButton
                  aria-pressed={gridShown}
                  className={cn(
                    "nodrag nokey nopan",
                    !gridShown && "text-muted-foreground"
                  )}
                  icon={Grid3x3}
                  label="Grid"
                  onClick={() => setGridShown((shown) => !shown)}
                  size="xs"
                  variant={gridShown ? "surface" : "glass"}
                />
                <ModelAxisGizmo onSnap={moveTo} view={onScreen} />
              </div>
            </motion.div>
          )}
          {!loading && error === null && (
            <motion.p
              {...popover}
              className="pointer-events-none absolute right-24 bottom-2 left-2 w-fit rounded-md bg-glass-bg/80 px-2 py-1 text-[0.625rem] text-muted-foreground leading-snug"
              key="hint"
            >
              Drag to turn · scroll for the lens · double-click for the default
            </motion.p>
          )}
          {loading && !quiet && (
            <motion.output
              {...popover}
              className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-meta text-muted-foreground"
              key="loading"
            >
              Loading the model…
            </motion.output>
          )}
          {error !== null && (
            <motion.output
              {...popover}
              className="absolute inset-x-0 bottom-3 text-center text-badge-danger-text text-meta"
              key="error"
            >
              {error}
            </motion.output>
          )}
        </AnimatePresence>
        {onClose && (
          <IconButton
            className="nodrag nokey nopan absolute top-2 right-2 z-10 text-muted-foreground"
            icon={Minimize2}
            label="Close"
            onClick={onClose}
            size="xs"
            variant="glass"
          />
        )}
      </div>
      {onLookChange && (
        <div
          className="nodrag nokey nopan flex flex-col gap-1.5 border-glass-inset-border border-t p-2"
          data-slot="model-look"
        >
          <LookRow label="Light">
            <SegmentedControl
              items={MODEL_LIGHT_CHOICES}
              onValueChange={(value) => {
                const light = MODEL_LIGHT_CHOICES.find(
                  (choice) => choice.value === value
                )?.value;
                if (light !== undefined) {
                  onLookChange({ ...look, light });
                }
              }}
              value={look.light}
            />
          </LookRow>
          <LookRow label="Shading">
            <SegmentedControl
              items={MODEL_SHADING_CHOICES}
              onValueChange={(value) => {
                const shading = MODEL_SHADING_CHOICES.find(
                  (choice) => choice.value === value
                )?.value;
                if (shading !== undefined) {
                  onLookChange({ ...look, shading });
                }
              }}
              value={look.shading}
            />
          </LookRow>
        </div>
      )}
    </div>
  );
}

/**
 * A preset's options at the view's left edge. The copy that leaves on
 * popover's exit is inert: its presses would carry the look it was drawn
 * with and pick the preset again.
 */
function PresetOptions({
  motionProps,
  children,
}: {
  motionProps: MotionProps;
  children: React.ReactNode;
}) {
  const present = useIsPresent();
  return (
    <motion.div
      {...motionProps}
      className="pointer-events-auto flex flex-col gap-2"
      data-slot="model-options"
      inert={!present}
    >
      <TooltipProvider>{children}</TooltipProvider>
    </motion.div>
  );
}

/** One of a preset's options in the view: the Grid toggle's look, named on hover. */
function OptionToggle({
  icon,
  label,
  pressed,
  onPress,
}: {
  icon: IconComponent;
  label: string;
  pressed: boolean;
  onPress: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <IconButton
          aria-pressed={pressed}
          className={cn(
            "nodrag nokey nopan",
            !pressed && "text-muted-foreground"
          )}
          icon={icon}
          label={label}
          onClick={onPress}
          size="xs"
          variant={pressed ? "surface" : "glass"}
        />
      </TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

function LookRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would bring its own border and legend
    <div aria-label={label} className="flex items-center gap-2" role="group">
      <span className="w-14 shrink-0 text-meta text-muted-foreground">
        {label}
      </span>
      {children}
    </div>
  );
}
