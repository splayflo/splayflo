import {
  BufferGeometry,
  Float32BufferAttribute,
  LineBasicMaterial,
  LineSegments,
  type Mesh,
  WireframeGeometry,
} from "three";
import { MODEL_WIRE_COLOR } from "./constants";
import type { ModelNote } from "./types";

export type ModelWires = {
  /** What Wire needs said about the file: triangles only, or polygons that did not line up. */
  notes: readonly ModelNote[];
  show: (shown: boolean) => void;
  dispose: () => void;
};

/**
 * Wire shading's lines: on each mesh, the sides of the file's own polygons
 * (an FBX's, `attachFbxPolygons`) or, where there are none to draw, every
 * triangle's. Hidden until shown. A file that keeps no
 * polygons (every glTF) says it holds triangles only; one that keeps them but
 * where a mesh's did not line up says it is shown as triangles.
 */
export function createModelWires(
  meshes: Iterable<Mesh>,
  keepsPolygons: boolean
): ModelWires {
  const material = new LineBasicMaterial({ color: MODEL_WIRE_COLOR });
  const lines: LineSegments[] = [];
  let asTriangles = false;
  for (const mesh of meshes) {
    const sides = mesh.geometry.userData.polygonEdges;
    let edges: BufferGeometry;
    if (sides instanceof Float32Array) {
      edges = new BufferGeometry();
      edges.setAttribute("position", new Float32BufferAttribute(sides, 3));
    } else {
      asTriangles = true;
      edges = new WireframeGeometry(mesh.geometry);
    }
    const line = new LineSegments(edges, material);
    line.name = "model-wire";
    line.visible = false;
    mesh.add(line);
    lines.push(line);
  }
  let notes: ModelNote[] = [];
  if (asTriangles) {
    notes = [keepsPolygons ? "unmatched" : "triangles"];
  }
  return {
    notes,
    show(shown) {
      for (const line of lines) {
        line.visible = shown;
      }
    },
    dispose() {
      for (const line of lines) {
        line.removeFromParent();
        line.geometry.dispose();
      }
      material.dispose();
    },
  };
}
