import { CLIENT_VIDEO_JOB_ID_PREFIX } from "./constants";

const CLIENT_VIDEO_JOB_ID =
  /^vj_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * True only for ids this client minted. PUT rejects everything else with `400`
 * before any intent or reservation exists, and adoption only ever considers
 * ids for which this returns false.
 */
export function isClientVideoJobId(id: string): boolean {
  return (
    id.startsWith(CLIENT_VIDEO_JOB_ID_PREFIX) && CLIENT_VIDEO_JOB_ID.test(id)
  );
}
