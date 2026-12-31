import { isRecord } from "@/types/typeguards/isRecord";

/** These errors describe the file or its access, independent of a retry. */
export function isUnavailableMediaFile(cause: unknown): boolean {
  if (!isRecord(cause)) {
    return false;
  }
  switch (cause.code) {
    case "ENOENT":
    case "ENOTDIR":
    case "EACCES":
    case "EPERM":
    case "EISDIR":
    case "ELOOP":
      return true;
    default:
      return false;
  }
}
