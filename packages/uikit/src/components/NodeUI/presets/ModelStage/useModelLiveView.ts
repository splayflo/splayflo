import { animate } from "motion/react";
import * as React from "react";
import {
  Box3,
  type Group,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  type PerspectiveCamera,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { MOTION_EASE, MOTION_MS, useMotionReduced } from "@/motion";
import { buildModelScene, type ModelScene } from "./buildModelScene";
import { clampModelView } from "./clampModelView";
import {
  DEFAULT_MODEL_VIEW,
  MODEL_FLOOR,
  MODEL_RENDER_MARGIN_PX,
  MODEL_VIEW_ELEVATION_RANGE,
  MODEL_VIEW_LONG_SIDE_PX,
  MODEL_WHEEL_SETTLE_MS,
} from "./constants";
import { createModelFloor, type ModelFloor } from "./createModelFloor";
import { createModelPainter, type ModelPainter } from "./createModelPainter";
import { cropModelPicture } from "./cropModelPicture";
import { lensAfterWheel } from "./lensAfterWheel";
import { loadModelFile } from "./loadModelFile";
import { readModelFloorPalette } from "./readModelFloorPalette";
import { releaseLiveRenderer } from "./releaseLiveRenderer";
import { sameModelView } from "./sameModelView";
import type { ModelLastFrame, ModelLook, ModelNote, ModelView } from "./types";
import { viewCamera } from "./viewCamera";
import { viewOfCamera } from "./viewOfCamera";

type UseModelLiveViewArgs = {
  canvas: React.RefObject<HTMLCanvasElement | null>;
  model: { bytes: () => Promise<ArrayBuffer>; mediaType: string };
  view: ModelView;
  /** The light and shading to draw in; a change restyles the model in place. */
  look: ModelLook;
  /** The floor grid is drawn; off, the model stands alone. A change redraws. */
  floorShown: boolean;
  /**
   * Off, nothing heavy starts: no WebGL context, no file read. The stage
   * holds it off while the view grows out of the card, so the growth never
   * stutters. On (the default), the view starts.
   */
  active?: boolean;
  /** Told once the model has been drawn for the first time, so a picture standing in can go. */
  onFirstFrame?: () => void;
  /** The angle once a gesture ends: one call per drag, wheel burst, pinch or reset. */
  onViewChange: (view: ModelView) => void;
  /** The canvas is pressed or released, for the open and the closed hand. */
  onDragging: (dragging: boolean) => void;
  /** A change of `view` from outside that this view should follow (its own Undo and Redo). */
  followedView: ModelView | null;
  /** The angle on screen, each time the camera draws: for the readout and the axis gizmo. */
  onCameraView?: (view: ModelView) => void;
};

export type ModelLiveViewState = {
  loading: boolean;
  error: string | null;
  /** What the view says about the loaded file (`ModelNote`). */
  notes: readonly ModelNote[];
};

export type ModelLiveViewControls = ModelLiveViewState & {
  /** Takes the camera to a view on the `camera` motion and writes it once it is there. */
  moveTo: (view: ModelView) => void;
  /**
   * The model as it is on screen now, drawn without the floor (`ModelLastFrame`):
   * the frame the view folds back with, and the picture, cropped as the View
   * is, that the card shows while the View of this angle draws. Null before
   * the model is in.
   */
  lastFrame: () => ModelLastFrame | null;
};

const [ELEVATION_LOW, ELEVATION_HIGH] = MODEL_VIEW_ELEVATION_RANGE;

/**
 * The live 3D view: one WebGL context for as long as it is open. Drag turns the
 * camera around the model (OrbitControls); the wheel or a pinch changes the
 * lens, refitting so the whole model stays in frame; a double-click returns to
 * the default angle, and `moveTo` (the axis gizmo) to any other. The camera
 * moves with the hand and the angle is reported once, when the gesture ends. A
 * new `model` reloads and keeps the angle; a new `look` restyles it in place.
 * A floor can lie under the model (`floorShown`), for this view only: the
 * View is drawn without it.
 */
export function useModelLiveView({
  canvas,
  model,
  view,
  look,
  floorShown,
  active = true,
  onFirstFrame,
  onViewChange,
  onDragging,
  followedView,
  onCameraView,
}: UseModelLiveViewArgs): ModelLiveViewControls {
  const [state, setState] = React.useState<ModelLiveViewState>({
    loading: true,
    error: null,
    notes: [],
  });
  const reduced = useMotionReduced();
  const reducedRef = React.useRef(reduced);
  reducedRef.current = reduced;
  const onViewChangeRef = React.useRef(onViewChange);
  onViewChangeRef.current = onViewChange;
  const onDraggingRef = React.useRef(onDragging);
  onDraggingRef.current = onDragging;
  const onCameraViewRef = React.useRef(onCameraView);
  onCameraViewRef.current = onCameraView;
  const onFirstFrameRef = React.useRef(onFirstFrame);
  onFirstFrameRef.current = onFirstFrame;
  // The angle on screen now: the camera's, kept here so a new model starts from it.
  const currentView = React.useRef<ModelView>(clampModelView(view));
  // The angle the app holds: what was last reported, or handed to the view.
  const reportedView = React.useRef<ModelView>(clampModelView(view));
  const apply = React.useRef<(next: ModelView) => void>(() => undefined);
  const glideTo = React.useRef<(next: ModelView) => void>(() => undefined);
  const modelKey = React.useRef(0);
  const lookRef = React.useRef(look);
  lookRef.current = look;
  const restyle = React.useRef<(next: ModelLook) => void>(() => undefined);
  const floorShownRef = React.useRef(floorShown);
  floorShownRef.current = floorShown;
  const showFloor = React.useRef<(shown: boolean) => void>(() => undefined);
  const captureFrame = React.useRef<() => ModelLastFrame | null>(() => null);

  // The renderer, camera and controls live as long as the canvas does.
  React.useEffect(() => {
    const element = canvas.current;
    if (!(element && active)) {
      return;
    }
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({
        canvas: element,
        alpha: true,
        antialias: true,
      });
    } catch (cause) {
      // No WebGL (blocked, or too many contexts): say so in the view, never take the page down.
      setState({
        loading: false,
        error: cause instanceof Error ? cause.message : String(cause),
        notes: [],
      });
      return;
    }
    renderer.setClearColor(0x00_00_00, 0);
    let painter: ModelPainter;
    try {
      painter = createModelPainter(renderer);
    } catch (cause) {
      releaseLiveRenderer(renderer, element);
      setState({
        loading: false,
        error: cause instanceof Error ? cause.message : String(cause),
        notes: [],
      });
      return;
    }
    const empty = new Scene();
    let modelScene: ModelScene | undefined;
    let bounds = new Box3();
    let camera: PerspectiveCamera = viewCamera(
      currentView.current,
      boundsOrUnit(bounds),
      1
    );
    const controls = new OrbitControls(camera, element);
    // OrbitControls writes an inline `cursor: auto` when an earlier instance on
    // this canvas is torn down (a new model, a development remount), and that
    // beats UIKit's open hand (`data-draggable`). The cursor is the CSS's.
    element.style.removeProperty("cursor");
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableDamping = false;
    controls.minPolarAngle = MathUtils.degToRad(90 - ELEVATION_HIGH);
    controls.maxPolarAngle = MathUtils.degToRad(90 - ELEVATION_LOW);
    const palette = readModelFloorPalette(element);
    let floor: ModelFloor | undefined;
    let frame = 0;
    let firstFrameTold = false;
    let wheelTimer: ReturnType<typeof setTimeout> | undefined;
    let resetting: { stop: () => void } | undefined;

    const aspect = () =>
      element.clientWidth / Math.max(1, element.clientHeight);
    const center = () => bounds.getCenter(new Vector3());
    const draw = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (modelScene) {
          painter.paint(modelScene, camera, floor?.group);
          // After the paint, so whatever stands in goes only once this frame is drawn.
          if (!firstFrameTold) {
            firstFrameTold = true;
            onFirstFrameRef.current?.();
            fadeFloorIn();
          }
        } else {
          renderer.render(empty, camera);
        }
        onCameraViewRef.current?.(currentView.current);
      });
    };
    // The floor comes in as the other instruments do, on `popover`'s enter,
    // once the model is drawn: the first frame shows the model alone.
    let floorFade: { stop: () => void } | undefined;
    const fadeFloorIn = () => {
      const group = floor?.group;
      if (!group) {
        return;
      }
      floorFade = animate(0, 1, {
        duration: reducedRef.current ? 0 : MOTION_MS.popoverIn / 1000,
        ease: MOTION_EASE.enter,
        onUpdate: (opacity) => {
          setFloorOpacity(group, opacity);
          draw();
        },
      });
    };
    const resize = () => {
      const width = Math.max(1, element.clientWidth);
      const height = Math.max(1, element.clientHeight);
      renderer.setPixelRatio(window.devicePixelRatio || 1);
      renderer.setSize(width, height, false);
      show(currentView.current);
    };
    // Rebuilds the camera for a view and points the controls at it.
    const show = (next: ModelView) => {
      currentView.current = next;
      camera = viewCamera(next, boundsOrUnit(bounds), aspect());
      reachFloor(camera, center());
      controls.object = camera;
      controls.target.copy(center());
      controls.update();
      draw();
    };
    apply.current = show;
    restyle.current = (next) => {
      if (modelScene) {
        modelScene.setLook(next);
        // Wire has notes of its own (a file of triangles only).
        const notes = modelScene.notes;
        setState((shown) =>
          sameNotes(shown.notes, notes) ? shown : { ...shown, notes }
        );
      }
      draw();
    };
    showFloor.current = (shown) => {
      if (floor) {
        floor.group.visible = shown;
      }
      draw();
    };
    // Drawn and read in one task: the drawing buffer is not kept after it is shown.
    captureFrame.current = () => {
      if (!modelScene) {
        return null;
      }
      const floorShown = floor?.group.visible === true;
      if (floor) {
        floor.group.visible = false;
      }
      try {
        painter.paint(modelScene, camera, floor?.group);
        const size = renderer.getDrawingBufferSize(new Vector2());
        const frame = document.createElement("canvas");
        frame.width = size.x;
        frame.height = size.y;
        frame.getContext("2d")?.drawImage(element, 0, 0);
        const margin = Math.round(
          (MODEL_RENDER_MARGIN_PX * Math.min(size.x, size.y)) /
            MODEL_VIEW_LONG_SIDE_PX
        );
        const cropped = cropModelPicture(
          frame,
          { width: size.x, height: size.y },
          margin
        );
        return cropped === null
          ? null
          : {
              frame,
              picture: cropped.picture.toDataURL("image/png"),
              crop: cropped.crop,
            };
      } catch {
        return null;
      } finally {
        if (floor) {
          floor.group.visible = floorShown;
        }
        draw();
      }
    };
    const report = () => {
      const next = viewOfCamera(camera, controls.target);
      // The lens is the controls' to leave alone: keep the one on screen.
      const turned = { ...next, lens: currentView.current.lens };
      currentView.current = turned;
      // A press that turned nothing, and the second end of a pinch, write nothing.
      if (sameModelView(turned, reportedView.current)) {
        return;
      }
      reportedView.current = turned;
      onViewChangeRef.current(turned);
    };

    controls.addEventListener("start", () => {
      resetting?.stop();
      onDraggingRef.current(true);
    });
    controls.addEventListener("change", () => {
      currentView.current = {
        ...viewOfCamera(camera, controls.target),
        lens: currentView.current.lens,
      };
      draw();
    });
    controls.addEventListener("end", () => {
      onDraggingRef.current(false);
      report();
    });

    // Wheel and pinch change the lens; the camera refits so nothing is cropped.
    const changeLens = (lens: number) => {
      const turned = viewOfCamera(camera, controls.target);
      show({ ...turned, lens });
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      resetting?.stop();
      changeLens(lensAfterWheel(currentView.current.lens, event.deltaY));
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(report, MODEL_WHEEL_SETTLE_MS);
    };
    const touches = new Map<number, { x: number; y: number }>();
    let pinchStart: { distance: number; lens: number } | undefined;
    const spread = () => {
      const [a, b] = [...touches.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    const onPointerDown = (event: PointerEvent) => {
      element.focus({ preventScroll: true });
      if (event.pointerType !== "touch") {
        return;
      }
      touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touches.size === 2) {
        pinchStart = { distance: spread(), lens: currentView.current.lens };
      }
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!touches.has(event.pointerId)) {
        return;
      }
      touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touches.size === 2 && pinchStart && pinchStart.distance > 0) {
        // Fingers apart: a longer lens, as pinching out zooms in.
        changeLens(
          clampLens(pinchStart.lens * (spread() / pinchStart.distance))
        );
      }
    };
    const onPointerEnd = (event: PointerEvent) => {
      if (!touches.delete(event.pointerId)) {
        return;
      }
      if (pinchStart && touches.size < 2) {
        pinchStart = undefined;
        report();
      }
    };
    // The app moves the camera to a view (double-click's default, a gizmo
    // end) and writes it once it is there; a view already on screen writes nothing.
    const glide = (target: ModelView) => {
      resetting?.stop();
      const from = currentView.current;
      const to = clampModelView(target);
      const spin = shortestTurn(from.azimuth, to.azimuth);
      const motion = animate(0, 1, {
        duration: reducedRef.current ? 0 : MOTION_MS.camera / 1000,
        ease: MOTION_EASE.move,
        onUpdate: (t) =>
          show({
            azimuth: from.azimuth + spin * t,
            elevation: from.elevation + (to.elevation - from.elevation) * t,
            lens: from.lens + (to.lens - from.lens) * t,
          }),
        onComplete: () => {
          show({ ...to });
          if (sameModelView(to, reportedView.current)) {
            return;
          }
          reportedView.current = { ...to };
          onViewChangeRef.current({ ...to });
        },
      });
      resetting = motion;
    };
    glideTo.current = glide;
    const onDoubleClick = () => glide(DEFAULT_MODEL_VIEW);

    element.addEventListener("wheel", onWheel, { passive: false });
    element.addEventListener("pointerdown", onPointerDown);
    element.addEventListener("pointermove", onPointerMove);
    element.addEventListener("pointerup", onPointerEnd);
    element.addEventListener("pointercancel", onPointerEnd);
    element.addEventListener("dblclick", onDoubleClick);
    const observer = new ResizeObserver(resize);
    observer.observe(element);

    // A new model: reload it, keep the angle.
    const load = async (key: number) => {
      try {
        const root = await loadModelFile(await model.bytes(), model.mediaType);
        if (key !== modelKey.current) {
          return;
        }
        modelScene?.dispose();
        modelScene = buildModelScene(root, lookRef.current);
        bounds = new Box3().setFromObject(modelScene.model);
        // After the bounds, so the floor never widens the framing.
        if (!bounds.isEmpty()) {
          floor = createModelFloor(bounds, palette);
          floor.group.visible = floorShownRef.current;
          setFloorOpacity(floor.group, 0);
          modelScene.scene.add(floor.group);
        }
        setState({ loading: false, error: null, notes: modelScene.notes });
        show(currentView.current);
      } catch (cause) {
        if (key === modelKey.current) {
          setState({
            loading: false,
            error: cause instanceof Error ? cause.message : String(cause),
            notes: [],
          });
        }
      }
    };
    modelKey.current += 1;
    setState({ loading: true, error: null, notes: [] });
    load(modelKey.current).catch(() => undefined);
    resize();

    return () => {
      modelKey.current += 1;
      cancelAnimationFrame(frame);
      clearTimeout(wheelTimer);
      resetting?.stop();
      floorFade?.stop();
      observer.disconnect();
      element.removeEventListener("wheel", onWheel);
      element.removeEventListener("pointerdown", onPointerDown);
      element.removeEventListener("pointermove", onPointerMove);
      element.removeEventListener("pointerup", onPointerEnd);
      element.removeEventListener("pointercancel", onPointerEnd);
      element.removeEventListener("dblclick", onDoubleClick);
      floor?.dispose();
      modelScene?.dispose();
      glideTo.current = () => undefined;
      restyle.current = () => undefined;
      showFloor.current = () => undefined;
      captureFrame.current = () => null;
      controls.dispose();
      painter.dispose();
      releaseLiveRenderer(renderer, element);
    };
  }, [canvas, model, active]);

  // A new light or shading restyles the model in place, from any source: its
  // own choice, its Undo, another device.
  // Keyed on its four fields, so a new object with the same look draws nothing.
  const { light, shading, cavity, occlusion } = look;
  React.useEffect(() => {
    restyle.current({ light, shading, cavity, occlusion });
  }, [light, shading, cavity, occlusion]);

  React.useEffect(() => {
    showFloor.current(floorShown);
  }, [floorShown]);

  // Its own Undo and Redo: the app hands the angle it came to, and the camera goes there.
  React.useEffect(() => {
    if (followedView) {
      reportedView.current = clampModelView(followedView);
      apply.current(reportedView.current);
    }
  }, [followedView]);

  const moveTo = React.useCallback(
    (view: ModelView) => glideTo.current(view),
    []
  );
  const lastFrame = React.useCallback(() => captureFrame.current(), []);
  return { ...state, moveTo, lastFrame };
}

/**
 * Widens the camera's depth range to take in the floor: `viewCamera` fits its
 * near and far planes to the model alone, and the floor reaches past it.
 */
function reachFloor(camera: PerspectiveCamera, center: Vector3): void {
  const distance = camera.position.distanceTo(center);
  camera.near = distance * 0.01;
  camera.far = distance + MODEL_FLOOR.extent * 2;
  camera.updateProjectionMatrix();
}

const clampLens = (lens: number): number => clampModelView({ lens }).lens;

/** Sets how strongly the floor's lines show: each keeps its own fade on top. */
function setFloorOpacity(group: Group, opacity: number): void {
  for (const child of group.children) {
    if (
      child instanceof LineSegments &&
      child.material instanceof LineBasicMaterial
    ) {
      child.material.opacity = opacity;
    }
  }
}

const sameNotes = (a: readonly ModelNote[], b: readonly ModelNote[]): boolean =>
  a.length === b.length && a.every((note, index) => note === b[index]);

function boundsOrUnit(bounds: Box3): Box3 {
  return bounds.isEmpty()
    ? new Box3(new Vector3(-0.5, -0.5, -0.5), new Vector3(0.5, 0.5, 0.5))
    : bounds;
}

/** The signed turn from one azimuth to another, the short way round. */
function shortestTurn(from: number, to: number): number {
  return ((((to - from) % 360) + 540) % 360) - 180;
}
