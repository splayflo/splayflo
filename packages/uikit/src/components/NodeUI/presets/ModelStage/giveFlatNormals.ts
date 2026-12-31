import type { Mesh } from "three";

/**
 * Gives a mesh whose file carries no normals one normal per triangle, the way
 * glTF says such a file is drawn ("implicit flat normals"), so every shading
 * and Clay's detail pass see the same faces. Answers whether it had to; a
 * mesh with normals is left alone. A file meant to look smooth then shows its
 * facets, which is why the stage says so (`ModelNote` "faceted").
 */
export function giveFlatNormals(mesh: Mesh): boolean {
  const geometry = mesh.geometry;
  if (geometry.hasAttribute("normal")) {
    return false;
  }
  const flat = geometry.index === null ? geometry : geometry.toNonIndexed();
  flat.computeVertexNormals();
  if (flat !== geometry) {
    mesh.geometry = flat;
    geometry.dispose();
  }
  return true;
}
