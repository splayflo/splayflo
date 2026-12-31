import { Mesh, type Object3D } from "three";
import { fbxPolygonEdges } from "./fbxPolygonEdges";
import type { FbxPolygons } from "./readFbxPolygons";

const pointKey = (x: number, y: number, z: number) =>
  `${Math.fround(x)},${Math.fround(y)},${Math.fround(z)}`;

/**
 * Gives each mesh of a loaded FBX the sides of its Geometry's own polygons
 * (`fbxPolygonEdges`), in its geometry's `userData.polygonEdges`, so Wire can
 * draw the file's polygons rather than the triangles three cut them into. A
 * Geometry belongs to a mesh when every point of the mesh is one of its
 * points, as three wrote them (single precision, unmoved), each used once;
 * three drops the triangles of a degenerate polygon, so the triangles are
 * never counted. A mesh nothing matches, or a Geometry three placed
 * elsewhere (a geometric transform), gets none. The root is marked
 * `userData.keepsPolygons`: this file had polygons to show, so a mesh drawn
 * as triangles is a mismatch to say, not the file's own triangles.
 */
export function attachFbxPolygons(
  root: Object3D,
  polygons: readonly FbxPolygons[]
): void {
  root.userData.keepsPolygons = true;
  const unused = [...polygons];
  const pointSets = new Map<FbxPolygons, Set<string>>();
  const pointsOf = (geometry: FbxPolygons) => {
    let points = pointSets.get(geometry);
    if (points === undefined) {
      points = new Set();
      const { vertices } = geometry;
      for (let at = 0; at + 2 < vertices.length; at += 3) {
        points.add(
          pointKey(
            vertices[at] ?? 0,
            vertices[at + 1] ?? 0,
            vertices[at + 2] ?? 0
          )
        );
      }
      pointSets.set(geometry, points);
    }
    return points;
  };
  root.traverse((object) => {
    if (!(object instanceof Mesh)) {
      return;
    }
    const { geometry } = object;
    if (geometry.userData.polygonEdges instanceof Float32Array) {
      return;
    }
    const positions = geometry.getAttribute("position");
    const match = unused.findIndex((candidate) => {
      const points = pointsOf(candidate);
      for (let vertex = 0; vertex < positions.count; vertex += 1) {
        const key = pointKey(
          positions.getX(vertex),
          positions.getY(vertex),
          positions.getZ(vertex)
        );
        if (!points.has(key)) {
          return false;
        }
      }
      return positions.count > 0;
    });
    const found = unused[match];
    if (found === undefined) {
      return;
    }
    try {
      geometry.userData.polygonEdges = fbxPolygonEdges(found);
      unused.splice(match, 1);
    } catch {
      // A polygon naming a point the file lacks: drawn as triangles, and said so.
    }
  });
}
