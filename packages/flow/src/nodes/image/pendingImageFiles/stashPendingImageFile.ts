import { PENDING_IMAGE_FILES } from "./constants";

export function stashPendingImageFile(nodeId: string, file: File): void {
  PENDING_IMAGE_FILES.set(nodeId, file);
}
