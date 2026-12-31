import type { Vec3 } from "@/components/NodeUI/CameraPathEditor/types";

function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function along(origin: Vec3, direction: Vec3, distance: number): Vec3 {
  return {
    x: origin.x + direction.x * distance,
    y: origin.y + direction.y * distance,
    z: origin.z + direction.z * distance,
  };
}

/**
 * Where a pointer ray from `origin` meets the sphere of `radius` about the
 * scene origin: the near hit when it strikes, and otherwise the point on the
 * sphere closest to the ray, so a drag off the edge slides along the rim
 * instead of stopping. `undefined` only for a ray with no direction.
 */
export function projectRayOnSphere(
  origin: Vec3,
  direction: Vec3,
  radius: number
): Vec3 | undefined {
  const length = Math.hypot(direction.x, direction.y, direction.z);
  if (length === 0) {
    return;
  }
  const unit = {
    x: direction.x / length,
    y: direction.y / length,
    z: direction.z / length,
  };
  const b = dot(origin, unit);
  const c = dot(origin, origin) - radius * radius;
  const discriminant = b * b - c;
  if (discriminant >= 0) {
    const root = Math.sqrt(discriminant);
    const near = -b - root;
    const far = -b + root;
    if (near >= 0) {
      return along(origin, unit, near);
    }
    if (far >= 0) {
      return along(origin, unit, far);
    }
  }
  const closest = along(origin, unit, Math.max(0, -b));
  const reach = Math.hypot(closest.x, closest.y, closest.z);
  if (reach === 0) {
    return { x: 0, y: 0, z: radius };
  }
  const scale = radius / reach;
  return { x: closest.x * scale, y: closest.y * scale, z: closest.z * scale };
}
