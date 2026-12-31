import { CLIENT_IMAGE_JOB_ID_PREFIX } from "./constants";

/** `ij_` + a lowercase uuid; `crypto.randomUUID` is always lowercase. */
export function mintImageJobId(): string {
  return `${CLIENT_IMAGE_JOB_ID_PREFIX}${crypto.randomUUID()}`;
}
