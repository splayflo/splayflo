import { CLIENT_MODEL_JOB_ID_PREFIX } from "./constants";

const CLIENT_MODEL_JOB_ID =
  /^mj_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** True only for 3D model job ids this client minted; the same rule as the video id. */
export function isClientModelJobId(id: string): boolean {
  return (
    id.startsWith(CLIENT_MODEL_JOB_ID_PREFIX) && CLIENT_MODEL_JOB_ID.test(id)
  );
}
