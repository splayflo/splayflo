import { LoadingManager, type Object3D } from "three";
import { attachFbxPolygons } from "./attachFbxPolygons";
import { modelUrlModifier } from "./modelUrlModifier";
import { pickModelLoader } from "./pickModelLoader";
import { readFbxPolygons } from "./readFbxPolygons";

/**
 * Reads a stored GLB or FBX into three.js objects. three and the loader come
 * in only when this runs. Every URL the file names resolves to nothing
 * (`modelUrlModifier`), so a texture it names a file for shows untextured and
 * makes no request. An FBX's meshes carry its polygons for Wire
 * (`attachFbxPolygons`). A type that is neither rejects.
 */
export async function loadModelFile(
  bytes: ArrayBuffer,
  mediaType: string
): Promise<Object3D> {
  const loader = pickModelLoader(mediaType);
  if (loader === null) {
    throw new Error(`A ${mediaType || "file"} is not a model file`);
  }
  const manager = new LoadingManager();
  manager.setURLModifier(modelUrlModifier);
  if (loader === "fbx") {
    const { FBXLoader } = await import("three/addons/loaders/FBXLoader.js");
    const root = new FBXLoader(manager).parse(bytes, "");
    attachFbxPolygons(root, readFbxPolygons(bytes));
    return root;
  }
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const gltf = await new GLTFLoader(manager).parseAsync(bytes, "");
  return gltf.scene;
}
