import { CLIENT_IMAGE_JOB_ID_PREFIX } from "./constants";

const CLIENT_IMAGE_JOB_ID =
  /^ij_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** True only for image job ids this client minted: `ij_` + a lowercase uuid. */
export function isClientImageJobId(id: string): boolean {
  return (
    id.startsWith(CLIENT_IMAGE_JOB_ID_PREFIX) && CLIENT_IMAGE_JOB_ID.test(id)
  );
}
