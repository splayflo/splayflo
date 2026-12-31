import { CLIENT_VIDEO_JOB_ID_PREFIX } from "./constants";

export function mintVideoJobId(): string {
  return `${CLIENT_VIDEO_JOB_ID_PREFIX}${crypto.randomUUID()}`;
}
