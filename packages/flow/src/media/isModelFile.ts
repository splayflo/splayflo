import { MODEL_MIME_EXTENSIONS } from "./constants";
import { normalizeMimeType } from "./normalizeMimeType";

const MODEL_EXTENSIONS: ReadonlySet<string> = new Set(
  Object.values(MODEL_MIME_EXTENSIONS)
);

/**
 * A GLB or FBX by its type or its extension, read off the File alone: a
 * browser often reports no type for either. The bytes decide when it is
 * stored (`storeModelFile`).
 */
export function isModelFile(file: Pick<File, "name" | "type">): boolean {
  if (Object.hasOwn(MODEL_MIME_EXTENSIONS, normalizeMimeType(file.type))) {
    return true;
  }
  const extension = /\.([^./\\]+)$/.exec(file.name)?.[1]?.toLowerCase();
  return extension !== undefined && MODEL_EXTENSIONS.has(extension);
}
