import type { CameraKeyframe } from "@splayflo/models";
import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  EdgesGeometry,
  Group,
  HemisphereLight,
  Line,
  LineBasicMaterial,
  LineLoop,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  CAMERA_DISTANCE_RANGE,
  WHEEL_SETTLE_MS,
} from "@/components/NodeUI/CameraPathEditor/constants";
import type {
  CameraPose,
  Vec3,
} from "@/components/NodeUI/CameraPathEditor/types";
import { directionPose } from "@/components/NodeUI/CameraPathEditor/utils/directionPose";
import { interpolatePose } from "@/components/NodeUI/CameraPathEditor/utils/interpolatePose";
import { posePosition } from "@/components/NodeUI/CameraPathEditor/utils/posePosition";
import { projectRayOnSphere } from "@/components/NodeUI/CameraPathEditor/utils/projectRayOnSphere";

/** Stage units per unit of fal distance: the ring marks distance 1. */
const UNIT = 2;
/** The subject's height on the stage; its width follows the image. */
const SUBJECT_HEIGHT = 1.1;
const DEFAULT_ASPECT = 16 / 9;
const PATH_SAMPLES = 96;
const RING_SEGMENTS = 128;
const ARC_SEGMENTS = 48;
const TICK_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];
const VIEW_FOV = 36;
/** The viewer opens front-right and above the subject, as fal's stage does. */
const VIEW_START = { azimuth: 38, elevation: 22, distance: 3.1 };
/** Distance change per wheel delta unit, as an exponent. */
const WHEEL_RATE = 0.0015;
const GRID_SIZE = 8;
const GRID_DIVISIONS = 16;

export type StagePalette = {
  /** The camera, its path and its aim. */
  primary: string;
  keyframe: string;
  /** The ring, the ticks and the elevation arc. */
  line: string;
  grid: string;
  /** The stand-in subject when no image is wired. */
  subject: string;
};

export type StageCallbacks = {
  /** A mid-gesture pose from a drag or a scroll on the camera. */
  onPoseChange: (pose: CameraPose) => void;
  onGestureEnd: () => void;
  isDisabled: () => boolean;
  /** The pose the editor shows now; a gesture starts from it. */
  currentPose: () => CameraPose;
};

export type StageWorld = {
  setPath: (
    keyframes: readonly CameraKeyframe[],
    pose: CameraPose,
    activeIndex: number
  ) => void;
  setImage: (url: string | undefined, aspect: number | undefined) => void;
  setPalette: (palette: StagePalette) => void;
  dispose: () => void;
};

function toVector(point: Vec3): Vector3 {
  return new Vector3(point.x, point.y, point.z);
}

function gridGeometry(): BufferGeometry {
  const half = GRID_SIZE / 2;
  const step = GRID_SIZE / GRID_DIVISIONS;
  const points: Vector3[] = [];
  for (let line = 0; line <= GRID_DIVISIONS; line += 1) {
    const at = -half + line * step;
    points.push(
      new Vector3(-half, 0, at),
      new Vector3(half, 0, at),
      new Vector3(at, 0, -half),
      new Vector3(at, 0, half)
    );
  }
  return new BufferGeometry().setFromPoints(points);
}

function ringPoints(): Vector3[] {
  return Array.from({ length: RING_SEGMENTS }, (_, index) =>
    toVector(
      posePosition(
        {
          azimuth: (index / RING_SEGMENTS) * 360,
          elevation: 0,
          distance: 1,
        },
        UNIT
      )
    )
  );
}

function arcPoints(pose: CameraPose): Vector3[] {
  return Array.from({ length: ARC_SEGMENTS + 1 }, (_, index) =>
    toVector(
      posePosition(
        {
          azimuth: pose.azimuth,
          elevation: -90 + (index / ARC_SEGMENTS) * 180,
          distance: pose.distance,
        },
        UNIT
      )
    )
  );
}

function pathPoints(keyframes: readonly CameraKeyframe[]): Vector3[] {
  return Array.from({ length: PATH_SAMPLES + 1 }, (_, index) =>
    toVector(
      posePosition(interpolatePose(keyframes, index / PATH_SAMPLES), UNIT)
    )
  );
}

/**
 * The 3D stage: the subject at the origin, a ring at distance 1, the camera
 * with its path and keyframes, and an orbit view around it all. Dragging the
 * camera moves it over the sphere at its current distance, scrolling on it
 * changes the distance, and every other drag or scroll moves the view.
 * Renders on demand only. Throws when the browser has no WebGL.
 */
export function createStageWorld(
  host: HTMLElement,
  canvas: HTMLCanvasElement,
  callbacks: StageCallbacks
): StageWorld {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x00_00_00, 0);

  const scene = new Scene();
  const view = new PerspectiveCamera(VIEW_FOV, 1, 0.05, 100);
  view.position.copy(toVector(posePosition(VIEW_START, UNIT)));
  view.lookAt(0, 0, 0);

  scene.add(new HemisphereLight(0xff_ff_ff, 0x44_44_44, 2.4));
  const sun = new DirectionalLight(0xff_ff_ff, 1.4);
  sun.position.set(3, 6, 4);
  scene.add(sun);

  const subjectMaterial = new MeshBasicMaterial({
    side: DoubleSide,
    transparent: true,
  });
  const subjectEdgeMaterial = new LineBasicMaterial({ transparent: true });
  const subjectGeometry = new PlaneGeometry(1, 1);
  const subject = new Mesh(subjectGeometry, subjectMaterial);
  const subjectEdges = new LineSegments(
    new EdgesGeometry(subjectGeometry),
    subjectEdgeMaterial
  );
  subject.add(subjectEdges);
  scene.add(subject);

  const gridMaterial = new LineBasicMaterial({
    transparent: true,
    opacity: 0.5,
  });
  const grid = new LineSegments(gridGeometry(), gridMaterial);
  grid.position.y = -SUBJECT_HEIGHT / 2;
  scene.add(grid);

  const lineMaterial = new LineBasicMaterial({
    transparent: true,
    opacity: 0.7,
  });
  scene.add(
    new LineLoop(new BufferGeometry().setFromPoints(ringPoints()), lineMaterial)
  );
  const tickGeometry = new SphereGeometry(0.028, 8, 6);
  const tickMaterial = new MeshBasicMaterial();
  for (const azimuth of TICK_ANGLES) {
    const tick = new Mesh(tickGeometry, tickMaterial);
    tick.position.copy(
      toVector(posePosition({ azimuth, elevation: 0, distance: 1 }, UNIT))
    );
    scene.add(tick);
  }

  const arcMaterial = new LineBasicMaterial({
    transparent: true,
    opacity: 0.45,
  });
  const arc = new Line(new BufferGeometry(), arcMaterial);
  arc.frustumCulled = false;
  scene.add(arc);

  const primaryLineMaterial = new LineBasicMaterial();
  const path = new Line(new BufferGeometry(), primaryLineMaterial);
  path.frustumCulled = false;
  scene.add(path);

  const aimMaterial = new LineBasicMaterial({
    transparent: true,
    opacity: 0.45,
  });
  const aim = new Line(new BufferGeometry(), aimMaterial);
  aim.frustumCulled = false;
  scene.add(aim);

  const primaryMaterial = new MeshBasicMaterial();
  const handle = new Mesh(new SphereGeometry(0.06, 16, 12), primaryMaterial);
  scene.add(handle);

  const markerGeometry = new SphereGeometry(0.05, 16, 12);
  const activeMarkerGeometry = new SphereGeometry(0.075, 16, 12);
  const markerMaterial = new MeshBasicMaterial();
  const markers = new Group();
  scene.add(markers);

  const bodyMaterial = new MeshStandardMaterial({
    roughness: 0.45,
    metalness: 0.1,
  });
  const gizmo = new Group();
  const body = new Mesh(new BoxGeometry(0.36, 0.26, 0.28), bodyMaterial);
  const lens = new Mesh(
    new CylinderGeometry(0.09, 0.11, 0.18, 24),
    bodyMaterial
  );
  // `lookAt` turns a group's +z toward its target, so the lens points +z.
  lens.rotation.x = Math.PI / 2;
  lens.position.z = 0.22;
  // Invisible, and larger than the body, so the camera is easy to grab.
  const hitTarget = new Mesh(
    new SphereGeometry(0.42, 12, 8),
    new MeshBasicMaterial({ visible: false })
  );
  gizmo.add(body, lens, hitTarget);
  scene.add(gizmo);

  const raycaster = new Raycaster();
  const pointer = new Vector2();
  let disposed = false;
  let drag: { pointerId: number; azimuth: number; distance: number } | null =
    null;
  let wheelTimer: ReturnType<typeof setTimeout> | undefined;

  const render = () => {
    if (!disposed) {
      renderer.render(scene, view);
    }
  };

  const aimRay = (event: PointerEvent | WheelEvent) => {
    const box = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      -((event.clientY - box.top) / box.height) * 2 + 1
    );
    raycaster.setFromCamera(pointer, view);
  };

  const overCamera = (event: PointerEvent | WheelEvent): boolean => {
    aimRay(event);
    return raycaster.intersectObject(hitTarget, false).length > 0;
  };

  // Registered before OrbitControls adds its own listener, so a press on the
  // camera can stop the view from starting to orbit.
  const onPointerDown = (event: PointerEvent) => {
    if (callbacks.isDisabled() || event.button !== 0 || !overCamera(event)) {
      return;
    }
    event.stopImmediatePropagation();
    event.preventDefault();
    const pose = callbacks.currentPose();
    drag = {
      pointerId: event.pointerId,
      azimuth: pose.azimuth,
      distance: pose.distance,
    };
    canvas.setPointerCapture(event.pointerId);
    // One cursor at a time: the grab hover yields to the grabbing drag.
    delete host.dataset.hover;
    host.dataset.drag = "camera";
  };

  const onPointerMove = (event: PointerEvent) => {
    if (drag === null) {
      host.dataset.hover = overCamera(event) ? "camera" : "stage";
      return;
    }
    if (event.pointerId !== drag.pointerId) {
      return;
    }
    aimRay(event);
    const hit = projectRayOnSphere(
      raycaster.ray.origin,
      raycaster.ray.direction,
      drag.distance * UNIT
    );
    if (hit === undefined) {
      return;
    }
    const angles = directionPose(hit, drag.azimuth);
    drag.azimuth = angles.azimuth;
    callbacks.onPoseChange({ ...angles, distance: drag.distance });
  };

  const onPointerEnd = (event: PointerEvent) => {
    if (drag === null || event.pointerId !== drag.pointerId) {
      return;
    }
    drag = null;
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    delete host.dataset.drag;
    callbacks.onGestureEnd();
  };

  // Captured on the host, ahead of the canvas, so a scroll on the camera never
  // reaches OrbitControls' zoom.
  const onWheel = (event: WheelEvent) => {
    if (callbacks.isDisabled() || !overCamera(event)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const pose = callbacks.currentPose();
    callbacks.onPoseChange({
      ...pose,
      distance: Math.min(
        CAMERA_DISTANCE_RANGE.max,
        Math.max(
          CAMERA_DISTANCE_RANGE.min,
          pose.distance * Math.exp(event.deltaY * WHEEL_RATE)
        )
      ),
    });
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(callbacks.onGestureEnd, WHEEL_SETTLE_MS);
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerEnd);
  canvas.addEventListener("pointercancel", onPointerEnd);
  host.addEventListener("wheel", onWheel, { capture: true, passive: false });

  const controls = new OrbitControls(view, canvas);
  controls.enablePan = false;
  controls.enableDamping = false;
  controls.minDistance = 3;
  controls.maxDistance = 18;
  controls.rotateSpeed = 0.8;
  controls.addEventListener("change", render);

  const resize = () => {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (width === 0 || height === 0) {
      return;
    }
    renderer.setSize(width, height, false);
    view.aspect = width / height;
    view.updateProjectionMatrix();
    render();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);

  let imageUrl: string | undefined;
  let texture: Texture | null = null;
  let subjectColor = "#888888";
  const loader = new TextureLoader();

  const sizeSubject = (aspect: number) => {
    subject.scale.set(SUBJECT_HEIGHT * aspect, SUBJECT_HEIGHT, 1);
  };

  const dressSubject = () => {
    subjectMaterial.map = texture;
    subjectMaterial.color.set(texture === null ? subjectColor : 0xff_ff_ff);
    subjectMaterial.opacity = texture === null ? 0.18 : 1;
    subjectMaterial.needsUpdate = true;
    subjectEdges.visible = texture === null;
  };

  sizeSubject(DEFAULT_ASPECT);
  dressSubject();
  resize();

  return {
    setPath(keyframes, pose, activeIndex) {
      const position = toVector(posePosition(pose, UNIT));
      gizmo.position.copy(position);
      gizmo.lookAt(0, 0, 0);
      aim.geometry.setFromPoints([position, new Vector3(0, 0, 0)]);
      arc.geometry.setFromPoints(arcPoints(pose));
      handle.position.copy(
        toVector(
          posePosition(
            { azimuth: pose.azimuth, elevation: 0, distance: 1 },
            UNIT
          )
        )
      );
      path.geometry.setFromPoints(pathPoints(keyframes));
      markers.clear();
      for (const [index, keyframe] of keyframes.entries()) {
        const marker = new Mesh(
          index === activeIndex ? activeMarkerGeometry : markerGeometry,
          index === activeIndex ? primaryMaterial : markerMaterial
        );
        marker.position.copy(toVector(posePosition(keyframe, UNIT)));
        markers.add(marker);
      }
      render();
    },

    setImage(url, aspect) {
      sizeSubject(aspect ?? DEFAULT_ASPECT);
      if (url === imageUrl) {
        render();
        return;
      }
      imageUrl = url;
      texture?.dispose();
      texture = null;
      dressSubject();
      render();
      if (url === undefined) {
        return;
      }
      loader.load(url, (loaded) => {
        if (disposed || imageUrl !== url) {
          loaded.dispose();
          return;
        }
        loaded.colorSpace = SRGBColorSpace;
        texture = loaded;
        if (aspect === undefined && loaded.image.naturalHeight > 0) {
          sizeSubject(loaded.image.naturalWidth / loaded.image.naturalHeight);
        }
        dressSubject();
        render();
      });
    },

    setPalette(palette) {
      bodyMaterial.color.set(palette.primary);
      primaryMaterial.color.set(palette.primary);
      primaryLineMaterial.color.set(palette.primary);
      aimMaterial.color.set(palette.primary);
      markerMaterial.color.set(palette.keyframe);
      lineMaterial.color.set(palette.line);
      tickMaterial.color.set(palette.line);
      arcMaterial.color.set(palette.line);
      subjectEdgeMaterial.color.set(palette.line);
      gridMaterial.color.set(palette.grid);
      subjectColor = palette.subject;
      dressSubject();
      render();
    },

    dispose() {
      disposed = true;
      clearTimeout(wheelTimer);
      observer.disconnect();
      controls.dispose();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerEnd);
      canvas.removeEventListener("pointercancel", onPointerEnd);
      host.removeEventListener("wheel", onWheel, { capture: true });
      delete host.dataset.drag;
      delete host.dataset.hover;
      scene.traverse((object) => {
        if (object instanceof Mesh || object instanceof Line) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material)
            ? object.material
            : [object.material];
          for (const material of materials) {
            material.dispose();
          }
        }
      });
      markerGeometry.dispose();
      activeMarkerGeometry.dispose();
      texture?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
