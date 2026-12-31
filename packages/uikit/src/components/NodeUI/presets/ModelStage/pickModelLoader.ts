/** Which three.js loader reads a stored model file, by its stored media type. */
export function pickModelLoader(mediaType: string): "gltf" | "fbx" | null {
  if (mediaType === "model/gltf-binary") {
    return "gltf";
  }
  return mediaType === "application/vnd.autodesk.fbx" ? "fbx" : null;
}
