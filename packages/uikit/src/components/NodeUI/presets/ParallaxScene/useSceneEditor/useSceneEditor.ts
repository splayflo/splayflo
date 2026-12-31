import { cancelFrame, frame as frameLoop } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  DEPTH_WHEEL_RATE,
  DISTANCE_RANGE,
  KEY_GESTURE_IDLE_MS,
  LENS_WHEEL_RATE,
  MOMENT_LABELS,
  NUDGE_FRAME_SHARE,
  NUDGE_FRAME_SHARE_LARGE,
  OBJECT_SIZE_RANGE,
  TAP_SLOP_PX,
  ZOOM_KEY_STEP,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  CameraKey,
  FrameObject,
  ParallaxPoint,
  ParallaxSize,
  SceneCamera,
  SceneEdit,
  SceneEditOptions,
  SceneFrame,
  SceneMoment,
  SceneMove,
  SceneOpening,
  ThingRecord,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { clamp } from "@/components/NodeUI/presets/ParallaxScene/utils/clamp";
import { clipLength } from "@/components/NodeUI/presets/ParallaxScene/utils/clipLength";
import { clipProgressAt } from "@/components/NodeUI/presets/ParallaxScene/utils/clipProgressAt";
import { hitTestObject } from "@/components/NodeUI/presets/ParallaxScene/utils/hitTestObject";
import { keyAt } from "@/components/NodeUI/presets/ParallaxScene/utils/keyAt";
import { momentProgress } from "@/components/NodeUI/presets/ParallaxScene/utils/momentProgress";
import { moveObjectAcross } from "@/components/NodeUI/presets/ParallaxScene/utils/moveObjectAcross";
import { moveObjectDepth } from "@/components/NodeUI/presets/ParallaxScene/utils/moveObjectDepth";
import { objectBoxFrom } from "@/components/NodeUI/presets/ParallaxScene/utils/objectBoxFrom";
import { placeAt } from "@/components/NodeUI/presets/ParallaxScene/utils/placeAt";
import { pointCamera } from "@/components/NodeUI/presets/ParallaxScene/utils/pointCamera";
import { pushCamera } from "@/components/NodeUI/presets/ParallaxScene/utils/pushCamera";
import { pushReferenceAt } from "@/components/NodeUI/presets/ParallaxScene/utils/pushReferenceAt";
import { recordOf } from "@/components/NodeUI/presets/ParallaxScene/utils/recordOf";
import { referenceAt } from "@/components/NodeUI/presets/ParallaxScene/utils/referenceAt";
import { sameKey } from "@/components/NodeUI/presets/ParallaxScene/utils/sameKey";
import { samePlace } from "@/components/NodeUI/presets/ParallaxScene/utils/samePlace";
import { truckCamera } from "@/components/NodeUI/presets/ParallaxScene/utils/truckCamera";
import { withKey } from "@/components/NodeUI/presets/ParallaxScene/utils/withKey";
import { withPlace } from "@/components/NodeUI/presets/ParallaxScene/utils/withPlace";
import { zoomCamera } from "@/components/NodeUI/presets/ParallaxScene/utils/zoomCamera";
import { advancePlayhead } from "@/components/NodeUI/presets/utils/advancePlayhead";
import type { WheelInput } from "./classifyWheel";

/** Keys held during a gesture. */
export type GestureMods = { shift: boolean; alt: boolean; meta: boolean };
/** What a pinch or a scroll does away from the selected thing: the lens, or the camera forward and back. */
export type PinchMode = "lens" | "move";
/** Lens in mm, or the selected thing's distance from home in meters (its world z, as the Moving things panel shows it). */
export type SceneSlider = { kind: "lens" | "distance"; value: number };
/** A two-finger touch: scale and pan since the second finger landed, pan in screen pixels. */
export type TwoFingerInput = {
  scale: number;
  pan: ParallaxPoint;
  box: ParallaxSize;
  phase: "start" | "move" | "end";
  /** At `start`: the fingers' midpoint, in fractions of the picture. */
  point?: ParallaxPoint;
};

export type SceneEditorInput = {
  frame: SceneFrame | null;
  move: SceneMove;
  playing: boolean;
  onPlayingChange: (playing: boolean) => void;
  onEdit: (edit: SceneEdit, options: SceneEditOptions) => void;
  /** A gesture ended: its edits were one undo step. */
  onGestureEnd: () => void;
  /** The picture is on screen in a visible tab. */
  visible: boolean;
  /** Full screen opens where the card was. */
  initial?: SceneOpening;
  /** Full screen has no Distance slider: its hint names scroll and pinch instead. */
  fullScreen?: boolean;
};

export type SceneEditor = {
  /** The moment being edited; null while playing or paused between the two. */
  moment: SceneMoment | null;
  /** Seconds on the timeline. */
  time: number;
  length: number;
  /** Eased progress of what the picture shows. */
  progress: number;
  /** Where the picture is on the timeline, 0–1: Start is 0, End is where one pass ends. */
  position: number;
  /** Only a tap away, `deselect` or its wire leaving the scene drops it. */
  selected: FrameObject | null;
  /** What a press does now. */
  hint: string;
  pinchMode: PinchMode;
  setPinchMode: (mode: PinchMode) => void;
  /** Lens, or Distance while a thing is selected; null when not editing. */
  slider: SceneSlider | null;
  showMoment: (moment: SceneMoment) => void;
  play: () => void;
  pause: () => void;
  scrub: (time: number) => void;
  /** Selects a thing by key (the full-screen list, the keyboard's way in). */
  select: (key: string) => void;
  /** Lets go of the selected thing; false when nothing was selected. */
  deselect: () => boolean;
  /** Takes the selection another view of the scene left (full screen, on close); shows no moment. */
  adoptSelection: (key: string | null) => void;
  /** A press at `point`, in fractions of the picture. */
  press: (point: ParallaxPoint, mods: GestureMods) => void;
  /** The drag's total since the press, in screen pixels over a picture drawn `box` large. */
  drag: (total: ParallaxPoint, box: ParallaxSize, mods: GestureMods) => void;
  /** The press ends; one that never moved past `TAP_SLOP_PX` is a tap. */
  release: () => void;
  wheel: (
    input: WheelInput,
    point: ParallaxPoint,
    box: ParallaxSize,
    mods: GestureMods
  ) => void;
  twoFinger: (input: TwoFingerInput) => void;
  startResize: () => boolean;
  /** The selected thing's size times `factor`, from where the resize began. */
  resize: (factor: number) => void;
  /** Ends a drag or a resize without a tap. */
  endDrag: () => void;
  setSlider: (value: number) => void;
  commitSlider: () => void;
  nudge: (direction: ParallaxPoint, large: boolean) => void;
  zoomStep: (direction: 1 | -1) => void;
};

type GestureKind = "drag" | "touch" | "resize" | "slide" | "keys" | "wheel";
/**
 * One undo step in the making, and what it has written so far: a wheel or a
 * key can arrive before the host has re-rendered with the last edit. Those
 * copies count only while the props they were written against are current.
 */
type Gesture = {
  id: string;
  kind: GestureKind;
  edited: boolean;
  /** A wheel run that began while no moment was shown: it only showed one, and edits nothing until it pauses. */
  showing: boolean;
  camera: SceneCamera | null;
  things: Record<string, ThingRecord>;
  basis: { move: SceneMove; frame: SceneFrame | null } | null;
};

/** What a press drags once it moves past the tap slop; `none`: the camera is locked. */
type PressDrag =
  | { kind: "point"; key: CameraKey }
  | { kind: "truck"; key: CameraKey; reference: number }
  | { kind: "thing"; key: CameraKey; thing: FrameObject }
  | { kind: "none" };
type Press = {
  point: ParallaxPoint;
  mods: GestureMods;
  at: SceneMoment;
  /** The thing under the press, if any. */
  target: string | null;
  drag: PressDrag | null;
};
type TouchBase = {
  at: SceneMoment;
  key: CameraKey;
  /** The selected thing, when the gesture began on it. */
  thing: FrameObject | null;
  /** Depths from the camera of the layer under the fingers and the one a push goes by. */
  truck: number | null;
  push: number | null;
};

const CENTER = { x: 0.5, y: 0.5 };
const UNIT_BOX = { width: 1, height: 1 };

/** What a person does to the picture, as edits for the host. */
export function useSceneEditor({
  frame,
  move,
  playing,
  onPlayingChange,
  onEdit,
  onGestureEnd,
  visible,
  initial,
  fullScreen = false,
}: SceneEditorInput): SceneEditor {
  const [moment, setMoment] = useState<SceneMoment | null>(
    initial?.moment ?? null
  );
  const [playhead, setPlayhead] = useState(initial?.time ?? 0);
  const [selectedKey, setSelectedKey] = useState<string | null>(
    initial?.selected ?? null
  );
  const [pinchMode, setPinchMode] = useState<PinchMode>("lens");
  const gesture = useRef<Gesture | null>(null);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<Press | null>(null);
  /** The touch's first press only showed a moment. */
  const pressShowed = useRef(false);
  const resizeBase = useRef<{ at: SceneMoment; thing: FrameObject } | null>(
    null
  );
  const touch = useRef<TouchBase | null>(null);
  const counter = useRef(0);
  const endGesture = useRef(onGestureEnd);
  useLayoutEffect(() => {
    endGesture.current = onGestureEnd;
  });

  const length = clipLength(move);
  const time = Math.min(playhead, length);
  const progress =
    moment === "start" ? 0 : moment === "end" ? 1 : clipProgressAt(move, time);
  const position =
    length <= 0
      ? 0
      : (moment === "start" ? 0 : moment === "end" ? move.duration : time) /
        length;
  const selected =
    frame?.objects.find((thing) => thing.key === selectedKey) ?? null;

  // Motion's frame loop wakes every display frame while anything is subscribed,
  // so the playhead subscribes only while it moves, once per play.
  const lengthRef = useRef(length);
  useLayoutEffect(() => {
    lengthRef.current = length;
  });
  const advancing = playing && moment === null && visible;
  useEffect(() => {
    if (!advancing) {
      return;
    }
    const advance = ({ delta }: { delta: number }) =>
      setPlayhead((current) =>
        advancePlayhead(current, delta, lengthRef.current)
      );
    frameLoop.update(advance, true);
    return () => cancelFrame(advance);
  }, [advancing]);

  // Whoever starts playback, a shown moment does not hold it still. The selection stays.
  useEffect(() => {
    if (playing) {
      setMoment(null);
    }
  }, [playing]);

  // A thing whose wire left the scene is let go; a scene still loading keeps it.
  useEffect(() => {
    if (selectedKey !== null && frame !== null && selected === null) {
      setSelectedKey(null);
    }
  }, [selectedKey, frame, selected]);

  /** Ends the gesture in progress now, so what comes next is a gesture of its own. */
  const finishGesture = () => {
    if (idleTimer.current) {
      clearTimeout(idleTimer.current);
      idleTimer.current = null;
    }
    const done = gesture.current;
    gesture.current = null;
    if (done?.edited) {
      endGesture.current();
    }
  };
  // Closing the editor ends a run that is still waiting for its pause.
  useEffect(() => finishGesture, []);
  const finishIf = (kinds: readonly GestureKind[]) => {
    if (gesture.current && kinds.includes(gesture.current.kind)) {
      finishGesture();
    }
  };
  /**
   * The gesture an edit belongs to. Key presses, and wheel events, with no
   * pause longer than `KEY_GESTURE_IDLE_MS` are one gesture; a slide lasts
   * until it is committed; anything else starts afresh.
   */
  const beginGesture = (kind: GestureKind): Gesture => {
    const current = gesture.current;
    const run = kind === "keys" || kind === "wheel";
    if (current?.kind === kind && (run || kind === "slide")) {
      if (run) {
        waitForPause();
      }
      return current;
    }
    finishGesture();
    counter.current += 1;
    const next: Gesture = {
      id: `${kind}:${counter.current}`,
      kind,
      edited: false,
      showing: false,
      camera: null,
      things: {},
      basis: null,
    };
    gesture.current = next;
    if (run) {
      waitForPause();
    }
    return next;
  };
  const waitForPause = () => {
    if (idleTimer.current) {
      clearTimeout(idleTimer.current);
    }
    idleTimer.current = setTimeout(finishGesture, KEY_GESTURE_IDLE_MS);
  };

  /** The gesture's own copies, while the props they were written against are current. */
  const copiesOf = (current: Gesture | null) =>
    current?.basis?.move === move && current.basis.frame === frame
      ? current
      : null;
  /** The scene as it is now: the props, with what the gesture wrote since they arrived. */
  const live = (): SceneFrame | null => {
    if (!frame) {
      return null;
    }
    const copies = copiesOf(gesture.current);
    return {
      ...frame,
      camera: copies?.camera ?? move.camera,
      objects: frame.objects.map((thing) => {
        const record = copies?.things[thing.key];
        return record ? { ...thing, ...record } : thing;
      }),
    };
  };
  const claim = (current: Gesture) => {
    if (!copiesOf(current)) {
      current.camera = null;
      current.things = {};
      current.basis = { move, frame };
    }
    current.edited = true;
  };
  const writeKey = (current: Gesture, at: SceneMoment, key: CameraKey) => {
    claim(current);
    const camera = withKey(current.camera ?? move.camera, at, key);
    current.camera = camera;
    onEdit(
      { kind: "move", move: { ...move, camera } },
      { gesture: current.id }
    );
  };
  /** Writes the thing's whole settings, so its stored record is complete after its first edit. */
  const writeThing = (
    current: Gesture,
    thing: FrameObject,
    record: ThingRecord
  ) => {
    claim(current);
    current.things[thing.key] = record;
    onEdit(
      { kind: "object", key: thing.key, object: { version: 1, ...record } },
      { gesture: current.id }
    );
  };
  const selectedIn = (scene: SceneFrame) =>
    scene.objects.find((thing) => thing.key === selectedKey) ?? null;
  /**
   * The selected thing when `point` is inside its outline: the outline is
   * drawn above everything, so a nearer thing covering that spot does not
   * hide it from a scroll or a pinch.
   */
  const selectedUnder = (
    scene: SceneFrame,
    at: SceneMoment,
    point: ParallaxPoint
  ) => {
    const thing = selectedIn(scene);
    const outline = thing
      ? objectBoxFrom({
          view: scene.view,
          visible: thing.visible,
          size: thing.size,
          place: placeAt(thing, at),
          key: keyAt(scene.camera, at),
        })
      : null;
    return outline &&
      point.x >= outline.left &&
      point.x <= outline.right &&
      point.y >= outline.top &&
      point.y <= outline.bottom
      ? thing
      : null;
  };

  const moveDepth = (
    current: Gesture,
    scene: SceneFrame,
    at: SceneMoment,
    thing: FrameObject,
    factor: number
  ) => {
    const record = recordOf(thing);
    const key = keyAt(scene.camera, at);
    writeThing(
      current,
      thing,
      withPlace(
        record,
        at,
        moveObjectDepth(placeAt(record, at), key, factor, scene.view)
      )
    );
  };
  const push = (
    current: Gesture,
    scene: SceneFrame,
    at: SceneMoment,
    factor: number
  ) => {
    const key = keyAt(scene.camera, at);
    const reference = pushReferenceAt(scene, at, key);
    if (scene.cameraLocked || reference === null) {
      return;
    }
    writeKey(current, at, pushCamera(key, factor, scene.view, reference));
  };

  /** Shows a keyframe, with the playhead at its time: Start at 0, End where the first pass ends. */
  const showMoment = (next: SceneMoment) => {
    onPlayingChange(false);
    setMoment(next);
    setPlayhead(next === "start" ? 0 : move.duration);
  };
  const nearer = (): SceneMoment => (progress < 0.5 ? "start" : "end");

  const press = (point: ParallaxPoint, mods: GestureMods) => {
    finishGesture();
    pending.current = null;
    pressShowed.current = false;
    const scene = live();
    if (!scene) {
      return;
    }
    if (moment === null) {
      showMoment(nearer());
      pressShowed.current = true;
      return;
    }
    pending.current = {
      point,
      mods,
      at: moment,
      target: hitTestObject(scene, momentProgress(moment), point),
      drag: null,
    };
  };

  /** What a press drags, decided as it moves past the tap slop; a key held at the press or now counts. */
  const startDrag = (pressed: Press, mods: GestureMods): PressDrag => {
    beginGesture("drag");
    const scene = live();
    if (!scene) {
      return { kind: "none" };
    }
    const key = keyAt(scene.camera, pressed.at);
    const thing =
      pressed.mods.meta || mods.meta
        ? null
        : (scene.objects.find((one) => one.key === pressed.target) ?? null);
    if (thing) {
      setSelectedKey(thing.key);
      return { kind: "thing", key, thing };
    }
    if (pressed.mods.shift || mods.shift) {
      const reference = referenceAt(scene, pressed.at, pressed.point, key);
      return scene.cameraLocked || reference === null
        ? { kind: "none" }
        : { kind: "truck", key, reference };
    }
    return { kind: "point", key };
  };

  const drag = (total: ParallaxPoint, box: ParallaxSize, mods: GestureMods) => {
    const pressed = pending.current;
    if (!(pressed && frame)) {
      return;
    }
    if (!pressed.drag) {
      if (Math.hypot(total.x, total.y) <= TAP_SLOP_PX) {
        return;
      }
      pressed.drag = startDrag(pressed, mods);
    }
    const current = gesture.current;
    const base = pressed.drag;
    if (current?.kind !== "drag") {
      return;
    }
    const { view } = frame;
    if (base.kind === "point") {
      writeKey(current, pressed.at, pointCamera(base.key, total, box, view));
    } else if (base.kind === "truck") {
      writeKey(
        current,
        pressed.at,
        truckCamera(base.key, total, box, view, base.reference)
      );
    } else if (base.kind === "thing") {
      const record = recordOf(base.thing);
      const place = moveObjectAcross(
        placeAt(record, pressed.at),
        base.key,
        total,
        box,
        view
      );
      writeThing(current, base.thing, withPlace(record, pressed.at, place));
    }
  };

  const release = () => {
    const pressed = pending.current;
    pending.current = null;
    pressShowed.current = false;
    if (!pressed) {
      return;
    }
    if (pressed.drag) {
      finishIf(["drag"]);
      return;
    }
    // A tap: the thing under it is selected, nothing under it lets go.
    const scene = live();
    if (scene) {
      setSelectedKey(
        hitTestObject(scene, momentProgress(pressed.at), pressed.point)
      );
    }
  };

  const wheel = (
    input: WheelInput,
    point: ParallaxPoint,
    box: ParallaxSize,
    mods: GestureMods
  ) => {
    if (!frame) {
      return;
    }
    if (moment === null) {
      // The whole run only shows the moment, not just its first event.
      finishGesture();
      beginGesture("wheel").showing = true;
      showMoment(nearer());
      return;
    }
    const current = beginGesture("wheel");
    const scene = live();
    if (current.showing || !scene) {
      return;
    }
    const at = moment;
    if (input.kind === "pan") {
      const key = keyAt(scene.camera, at);
      const reference = referenceAt(scene, at, point, key);
      if (!scene.cameraLocked && reference !== null) {
        writeKey(
          current,
          at,
          truckCamera(key, input.delta, box, scene.view, reference)
        );
      }
      return;
    }
    const thing = selectedUnder(scene, at, point);
    if (thing) {
      const factor =
        input.kind === "pinch"
          ? 1 / input.factor
          : Math.exp(input.deltaY * DEPTH_WHEEL_RATE);
      moveDepth(current, scene, at, thing, factor);
      return;
    }
    const factor =
      input.kind === "pinch"
        ? input.factor
        : Math.exp(-input.deltaY * LENS_WHEEL_RATE);
    if (mods.alt || pinchMode === "move") {
      push(current, scene, at, factor);
      return;
    }
    writeKey(current, at, zoomCamera(keyAt(scene.camera, at), factor));
  };

  const twoFinger = ({ scale, pan, box, phase, point }: TwoFingerInput) => {
    if (phase === "start") {
      // The first finger's press becomes part of this gesture: never a tap.
      const pressed = pending.current;
      pending.current = null;
      touch.current = null;
      // A first finger that only showed a moment makes the rest of its touch do nothing.
      if (!frame || pressShowed.current) {
        return;
      }
      if (moment === null) {
        showMoment(nearer());
        return;
      }
      beginGesture("touch");
      const scene = live();
      if (!scene) {
        return;
      }
      const key = keyAt(scene.camera, moment);
      const under = point ?? pressed?.point ?? CENTER;
      touch.current = {
        at: moment,
        key,
        thing: selectedUnder(scene, moment, under),
        truck: referenceAt(scene, moment, under, key),
        push: pushReferenceAt(scene, moment, key),
      };
    }
    const base = touch.current;
    const current = gesture.current;
    const scene = live();
    if (!(base && scene && current?.kind === "touch")) {
      return;
    }
    const { view, cameraLocked } = scene;
    if (base.thing) {
      // Only the thing moves: a truck from the fingers' drift would slide it
      // out from under them.
      const record = recordOf(base.thing);
      // Unspread fingers leave the place exactly as it was, with no rounding.
      const place =
        scale === 1
          ? placeAt(record, base.at)
          : moveObjectDepth(
              placeAt(record, base.at),
              base.key,
              1 / scale,
              view
            );
      const { key } = base.thing;
      // As the scene shows it now, with what this gesture already wrote.
      const shown = scene.objects.find((thing) => thing.key === key);
      if (!(shown && samePlace(place, placeAt(shown, base.at)))) {
        writeThing(current, base.thing, withPlace(record, base.at, place));
      }
    } else {
      let next = base.key;
      if (pinchMode === "lens") {
        next = zoomCamera(base.key, scale);
      } else if (!cameraLocked && base.push !== null) {
        next = pushCamera(base.key, scale, view, base.push);
      }
      if (!cameraLocked && base.truck !== null) {
        // A push has brought the layer under the fingers nearer by as much as the camera moved.
        next = truckCamera(
          next,
          pan,
          box,
          view,
          base.truck - (next.z - base.key.z)
        );
      }
      if (!sameKey(next, keyAt(scene.camera, base.at))) {
        writeKey(current, base.at, next);
      }
    }
    if (phase === "end") {
      touch.current = null;
      finishGesture();
    }
  };

  const startResize = () => {
    const scene = live();
    const thing = scene ? selectedIn(scene) : null;
    if (!(thing && moment)) {
      return false;
    }
    beginGesture("resize");
    resizeBase.current = { at: moment, thing };
    return true;
  };
  const resize = (factor: number) => {
    const base = resizeBase.current;
    const current = gesture.current;
    if (!(base && current?.kind === "resize")) {
      return;
    }
    const record = recordOf(base.thing);
    writeThing(current, base.thing, {
      ...record,
      size: clamp(record.size * factor, OBJECT_SIZE_RANGE),
    });
  };
  const endDrag = () => {
    pending.current = null;
    pressShowed.current = false;
    resizeBase.current = null;
    finishIf(["drag", "resize"]);
  };

  const nudge = (direction: ParallaxPoint, large: boolean) => {
    if (!(frame && moment)) {
      return;
    }
    const current = beginGesture("keys");
    const scene = live();
    if (!scene) {
      return;
    }
    const step = large ? NUDGE_FRAME_SHARE_LARGE : NUDGE_FRAME_SHARE;
    const delta = { x: direction.x * step, y: direction.y * step };
    const key = keyAt(scene.camera, moment);
    const thing = selectedIn(scene);
    if (thing) {
      const record = recordOf(thing);
      const place = moveObjectAcross(
        placeAt(record, moment),
        key,
        delta,
        UNIT_BOX,
        scene.view
      );
      writeThing(current, thing, withPlace(record, moment, place));
      return;
    }
    writeKey(current, moment, pointCamera(key, delta, UNIT_BOX, scene.view));
  };

  /** The slider's value for a scene: the lens in mm, or the selected thing's distance from home. */
  const sliderOf = (scene: SceneFrame, at: SceneMoment): SceneSlider => {
    const thing = selectedIn(scene);
    return thing
      ? { kind: "distance", value: placeAt(thing, at).z }
      : {
          kind: "lens",
          value: keyAt(scene.camera, at).zoom * move.paintingLens,
        };
  };
  const applySlider = (current: Gesture, value: number) => {
    const scene = live();
    if (!(scene && moment)) {
      return;
    }
    const key = keyAt(scene.camera, moment);
    const thing = selectedIn(scene);
    if (!thing) {
      writeKey(
        current,
        moment,
        zoomCamera(key, value / move.paintingLens / key.zoom)
      );
      return;
    }
    // The new distance from home, reached along the thing's ray from the
    // camera so it keeps its spot on the picture. A thing behind the camera
    // has no such ray, and a distance behind the camera is off the ray: both
    // leave it where it is.
    const depth = placeAt(thing, moment).z - key.z;
    const factor = (clamp(value, DISTANCE_RANGE) - key.z) / depth;
    if (depth > 0 && factor > 0) {
      moveDepth(current, scene, moment, thing, factor);
    }
  };
  const setSlider = (value: number) => {
    if (frame && moment) {
      applySlider(beginGesture("slide"), value);
    }
  };
  const zoomStep = (direction: 1 | -1) => {
    if (!(frame && moment)) {
      return;
    }
    const current = beginGesture("keys");
    const scene = live();
    if (!scene) {
      return;
    }
    const thing = selectedIn(scene);
    if (!thing) {
      const { value } = sliderOf(scene, moment);
      applySlider(current, value * (1 + ZOOM_KEY_STEP) ** direction);
      return;
    }
    // By its depth from the camera, along its ray, as a scroll moves it: a
    // thing behind home has no place on the slider's scale and is not
    // snapped onto it. A thing behind the camera stays where it is.
    if (placeAt(thing, moment).z > keyAt(scene.camera, moment).z) {
      moveDepth(
        current,
        scene,
        moment,
        thing,
        (1 + ZOOM_KEY_STEP) ** direction
      );
    }
  };

  const slider =
    frame && moment
      ? sliderOf({ ...frame, camera: move.camera }, moment)
      : null;

  const momentLabel = moment ? MOMENT_LABELS[moment] : "";
  let hint = "";
  if (frame) {
    if (moment === null) {
      hint = playing
        ? "Playing — press the picture to edit"
        : "Paused — press ▶ to play, or press the picture to edit";
    } else if (selected) {
      const depthControl = fullScreen ? "scroll or pinch on it" : "Distance";
      hint = `${selected.name} selected — drag to move it, ${depthControl} to move it nearer or farther, tap away to let go`;
    } else {
      hint = `Editing ${momentLabel} — drag to point the camera, or tap a moving thing`;
    }
  }

  return {
    moment,
    time,
    length,
    progress,
    position,
    selected,
    hint,
    pinchMode,
    setPinchMode,
    slider,
    showMoment,
    play: () => {
      setMoment(null);
      onPlayingChange(true);
    },
    pause: () => onPlayingChange(false),
    scrub: (next: number) => {
      onPlayingChange(false);
      setMoment(null);
      setPlayhead(Math.min(length, Math.max(0, next)));
    },
    select: (key: string) => {
      if (moment === null) {
        showMoment(nearer());
      }
      setSelectedKey(key);
    },
    deselect: () => {
      if (selectedKey === null) {
        return false;
      }
      setSelectedKey(null);
      return true;
    },
    adoptSelection: setSelectedKey,
    press,
    drag,
    release,
    wheel,
    twoFinger,
    startResize,
    resize,
    endDrag,
    setSlider,
    commitSlider: () => finishIf(["slide"]),
    nudge,
    zoomStep,
  };
}
