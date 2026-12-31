import {
  DEPTH_SCENE_FEEL,
  DEPTH_SCENE_SETTLE,
  DRAG_MIN_SPARE_PX,
} from "./constants";
import { createDepthRenderer } from "./createDepthRenderer";
import { createOneEuroFilter } from "./createOneEuroFilter";
import { createTiltReader } from "./createTiltReader";
import { easeMix } from "./easeMix";
import { mixTurn } from "./mixTurn";
import { readScreenAngle } from "./readScreenAngle";
import { renderSize } from "./renderSize";
import { requestLookAround } from "./requestLookAround";
import { sceneLayout } from "./sceneLayout";
import type {
  DepthRenderer,
  DepthScene,
  DepthSceneOptions,
  SceneMix,
  Turn,
} from "./types";

/**
 * The moving picture in `container`: a canvas laid out by `sceneLayout` and
 * centered, panned by a transform, drawn by the depth renderer. It follows the
 * phone once `begin` is granted motion, else the pointer; a touch or pen drag
 * adds to the pan. The container positions its children (`position:
 * relative`) and clips them; the scene adds its canvas, or the flat picture
 * when it cannot draw, and `dispose` takes it away again.
 */
export function createDepthScene(
  container: HTMLElement,
  options: DepthSceneOptions,
  deps: {
    createRenderer?: typeof createDepthRenderer;
    requestFrame?: (run: (time: number) => void) => number;
    cancelFrame?: (id: number) => void;
    win?: Window;
  } = {}
): DepthScene {
  const win = deps.win ?? window;
  const doc = container.ownerDocument;
  const createRenderer = deps.createRenderer ?? createDepthRenderer;
  const requestFrame =
    deps.requestFrame ?? ((run) => win.requestAnimationFrame(run));
  const cancelFrame =
    deps.cancelFrame ?? ((id) => win.cancelAnimationFrame(id));
  const feel = options.feel ?? DEPTH_SCENE_FEEL;
  const still = options.reducedMotion === true;
  const picture = {
    width: options.picture.naturalWidth,
    height: options.picture.naturalHeight,
  };
  const stage = () => ({
    width: container.clientWidth,
    height: container.clientHeight,
  });

  const listeners = new AbortController();
  const { signal } = listeners;
  const filterH = createOneEuroFilter(feel.filter);
  const filterV = createOneEuroFilter(feel.filter);
  const reader = createTiltReader(feel);

  let layout = sceneLayout(stage(), picture, options.fit);
  let canvas: HTMLCanvasElement | null = doc.createElement("canvas");
  let image: HTMLImageElement | null = null;
  let renderer: DepthRenderer | null = null;
  let frame: number | null = null;
  let disposed = false;
  let flat = false;
  let tilt: Turn | null = null;
  let listeningToTilt = false;
  let pointerTarget: Turn = { h: 0, v: 0 };
  let pointerTurn: Turn = { h: 0, v: 0 };
  let dragPan = 0;
  let dragging: { x: number; pan: number } | null = null;
  let shown: SceneMix = { pan: 0, panV: 0, px: 0, py: 0 };

  const place = (element: HTMLElement) => {
    const { width, height } = stage();
    element.style.position = "absolute";
    element.style.display = "block";
    element.style.left = `${(width - layout.width) / 2}px`;
    element.style.top = `${(height - layout.height) / 2}px`;
    element.style.width = `${layout.width}px`;
    element.style.height = `${layout.height}px`;
  };

  const draw = () => {
    if (!(renderer && canvas)) {
      return;
    }
    canvas.style.transform = `translate(${-shown.pan * layout.spareX}px, ${-shown.panV * layout.spareY}px)`;
    renderer.draw(
      shown.px,
      shown.py,
      feel.depth,
      renderSize(layout, picture, win.devicePixelRatio)
    );
  };

  const clampUnit = (value: number) => Math.max(-1, Math.min(1, value));

  const wake = () => {
    if (disposed || still || frame !== null || !renderer) {
      return;
    }
    frame = requestFrame(step);
  };

  function step(time: number) {
    frame = null;
    if (!tilt) {
      pointerTurn = {
        h: filterH.filter(pointerTarget.h, time),
        v: filterV.filter(pointerTarget.v, time),
      };
    }
    const mix = mixTurn(tilt ?? pointerTurn, feel);
    if (!tilt) {
      // A mouse corner gets the same total layer shift as one full edge.
      const edgeShift = Math.tanh(1 / feel.depthTurn);
      const scale = Math.max(1, Math.hypot(mix.px, mix.py) / edgeShift);
      mix.px /= scale;
      mix.py /= scale;
    }
    // The pan never passes the spare width: past ±1 the stage would show its background.
    const target = { ...mix, pan: clampUnit(mix.pan + dragPan) };
    shown = easeMix(shown, target, feel.frameEase);
    draw();
    const near = (a: number, b: number) => Math.abs(a - b) < DEPTH_SCENE_SETTLE;
    const settled =
      near(shown.pan, target.pan) &&
      near(shown.panV, target.panV) &&
      near(shown.px, target.px) &&
      near(shown.py, target.py) &&
      (tilt !== null ||
        (near(pointerTurn.h, pointerTarget.h) &&
          near(pointerTurn.v, pointerTarget.v)));
    if (!settled) {
      wake();
    }
  }

  const showFlat = () => {
    flat = true;
    listeners.abort();
    restoreTouchAction();
    if (frame !== null) {
      cancelFrame(frame);
      frame = null;
    }
    renderer?.dispose();
    renderer = null;
    canvas?.remove();
    canvas = null;
    image = doc.createElement("img");
    image.alt = options.picture.alt;
    image.src = options.picture.src;
    place(image);
    container.append(image);
  };

  const onOrientation = (event: DeviceOrientationEvent) => {
    // A browser without the sensor sends one empty event; it is not a reading.
    if (event.beta === null && event.gamma === null) {
      return;
    }
    tilt = reader.read(
      event.alpha,
      event.beta,
      event.gamma,
      win.performance.now(),
      readScreenAngle(win)
    );
    wake();
  };

  const onPointerMove = (event: PointerEvent) => {
    if (dragging) {
      const dragged =
        dragging.pan -
        (event.clientX - dragging.x) /
          Math.max(DRAG_MIN_SPARE_PX, layout.spareX);
      dragPan = clampUnit(dragged);
      if (dragPan !== dragged) {
        // Held at the edge: start over from here, so turning back moves at once.
        dragging = { x: event.clientX, pan: dragPan };
      }
      wake();
      return;
    }
    if (event.pointerType === "touch") {
      return;
    }
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    const across = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const down = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    pointerTarget = {
      h: clampUnit(across) * feel.speedDeg,
      v: clampUnit(down) * feel.speedDeg,
    };
    wake();
  };

  const onPointerLeave = () => {
    if (dragging) {
      return;
    }
    pointerTarget = { h: 0, v: 0 };
    wake();
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType !== "touch" && event.pointerType !== "pen") {
      return;
    }
    dragging = { x: event.clientX, pan: dragPan };
    try {
      container.setPointerCapture(event.pointerId);
    } catch {
      // An inactive pointer (InvalidStateError) drags without capture.
    }
  };

  const endDrag = () => {
    dragging = null;
  };

  const previousTouchAction = container.style.touchAction;
  const takesDrag = options.drag === true && !still;
  let touchActionSet = false;
  function restoreTouchAction() {
    if (touchActionSet) {
      container.style.touchAction = previousTouchAction;
      touchActionSet = false;
    }
  }

  try {
    renderer = createRenderer(
      canvas,
      options.picture,
      options.depth,
      options.convention,
      { maxStrength: feel.depth, adaptiveDepth: true }
    );
  } catch {
    showFlat();
  }

  if (renderer && canvas) {
    place(canvas);
    container.append(canvas);
    canvas.addEventListener("webglcontextlost", showFlat, { signal });
    if (still) {
      draw();
    } else {
      container.addEventListener("pointermove", onPointerMove, { signal });
      container.addEventListener("pointerleave", onPointerLeave, { signal });
      if (takesDrag) {
        container.style.touchAction = "none";
        touchActionSet = true;
        container.addEventListener("pointerdown", onPointerDown, { signal });
        container.addEventListener("pointerup", endDrag, { signal });
        container.addEventListener("pointercancel", endDrag, { signal });
      }
      wake();
    }
  }

  const observer = new ResizeObserver(() => {
    layout = sceneLayout(stage(), picture, options.fit);
    if (image) {
      place(image);
    }
    if (canvas) {
      place(canvas);
      if (still) {
        draw();
      } else {
        wake();
      }
    }
  });
  observer.observe(container);

  return {
    begin() {
      return requestLookAround(doc.documentElement).then((answer) => {
        if (
          answer.motion === "granted" &&
          renderer &&
          !(disposed || still || listeningToTilt)
        ) {
          listeningToTilt = true;
          win.addEventListener("deviceorientation", onOrientation, {
            signal,
          });
        }
        return answer;
      });
    },
    recenter() {
      if (disposed || still || flat) {
        return;
      }
      reader.reset();
      if (tilt) {
        tilt = { h: 0, v: 0 };
      }
      filterH.reset();
      filterV.reset();
      pointerTarget = { h: 0, v: 0 };
      pointerTurn = { h: 0, v: 0 };
      dragPan = 0;
      dragging = null;
      wake();
    },
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      listeners.abort();
      observer.disconnect();
      if (frame !== null) {
        cancelFrame(frame);
        frame = null;
      }
      renderer?.dispose();
      renderer = null;
      canvas?.remove();
      canvas = null;
      image?.remove();
      image = null;
      restoreTouchAction();
    },
    get input() {
      return tilt ? "tilt" : "pointer";
    },
    get flat() {
      return flat;
    },
  };
}
