import type {
  DepthLightAimDepths,
  DepthLighting,
  DepthLightKey,
  DepthLightPoint,
  DepthLightSettings,
} from "@/components/NodeUI/presets/DepthLight/DepthLight.types";

function mix(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

function mixPoint(
  from: DepthLightPoint,
  to: DepthLightPoint,
  t: number
): DepthLightPoint {
  return { x: mix(from.x, to.x, t), y: mix(from.y, to.y, t) };
}

function mixColor(
  from: DepthLightKey["color"],
  to: DepthLightKey["color"],
  t: number
): DepthLightKey["color"] {
  return [
    mix(from[0], to[0], t),
    mix(from[1], to[1], t),
    mix(from[2], to[2], t),
  ];
}

/**
 * The settings the renderer draws at `t` (0 Start, 1 End): every key number
 * moves in a straight line between the two, the scene holds still, and the
 * aim's depth runs between the depths read under each key's aim.
 */
export function lightingAt(
  lighting: DepthLighting,
  t: number,
  aimDepths: DepthLightAimDepths
): DepthLightSettings {
  const at = Math.min(1, Math.max(0, t));
  const { start, end, scene } = lighting;
  return {
    light: mixPoint(start.light, end.light, at),
    aim: mixPoint(start.aim, end.aim, at),
    lightDepth: mix(start.lightDepth, end.lightDepth, at),
    aimDepth: mix(aimDepths.start, aimDepths.end, at),
    range: scene.range,
    cone: mix(start.cone, end.cone, at),
    intensity: mix(start.intensity, end.intensity, at),
    ambient: mix(start.ambient, end.ambient, at),
    fog: mix(start.fog, end.fog, at),
    thickness: scene.thickness,
    color: mixColor(start.color, end.color, at),
  };
}
