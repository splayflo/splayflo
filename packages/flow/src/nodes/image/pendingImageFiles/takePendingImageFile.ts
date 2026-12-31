import { PENDING_IMAGE_FILES } from "./constants";

export function takePendingImageFile(nodeId: string): File | undefined {
  const file = PENDING_IMAGE_FILES.get(nodeId);
  PENDING_IMAGE_FILES.delete(nodeId);
  return file;
}
