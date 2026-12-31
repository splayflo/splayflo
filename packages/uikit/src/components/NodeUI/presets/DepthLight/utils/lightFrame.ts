import type {
  DepthLightPoint,
  DepthLightSettings,
} from "@/components/NodeUI/presets/DepthLight/DepthLight.types";

type Vector = [number, number, number];

/**
 * Where the renderer puts the light and which way it points: the light's
 * position, the unit direction to the aim, and the distance to it. The aim's
 * depth is `settings.aimDepth` when given, else the map under the aim.
 */
export function lightFrame(
  settings: DepthLightSettings,
  depthAt: (point: DepthLightPoint) => number,
  view: { aspect: number; tanHalf: number }
): { lightPos: Vector; lightDir: Vector; reach: number } {
  const place = (point: DepthLightPoint, z: number): Vector => [
    (point.x * 2 - 1) * view.aspect * view.tanHalf * z,
    ((1 - point.y) * 2 - 1) * view.tanHalf * z,
    z,
  ];
  const lightPos = place(settings.light, settings.range ** settings.lightDepth);
  const aim = place(
    settings.aim,
    settings.range ** (settings.aimDepth ?? depthAt(settings.aim))
  );
  const toAim: Vector = [
    aim[0] - lightPos[0],
    aim[1] - lightPos[1],
    aim[2] - lightPos[2],
  ];
  const distance = Math.hypot(...toAim);
  if (distance === 0) {
    return { lightPos, lightDir: [0, 0, 1], reach: 1 };
  }
  return {
    lightPos,
    lightDir: [toAim[0] / distance, toAim[1] / distance, toAim[2] / distance],
    reach: distance,
  };
}
