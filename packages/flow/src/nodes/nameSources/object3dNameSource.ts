import { fileNameToNodeName } from "@/naming/fileNameToNodeName";
import { toModelRef } from "@/nodes/modelView/toModelRef";
import type { NameSourceFn } from "./types";

/** A 3D Object is named from its file's name, as a media node's file is. */
export const object3dNameSource: NameSourceFn = (node) => {
  const model = toModelRef(node.data.model);
  return model !== null && fileNameToNodeName(model.name) !== null
    ? { fileName: model.name }
    : null;
};
