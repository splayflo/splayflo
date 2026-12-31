import { CLIENT_AUDIO_JOB_ID_PREFIX } from "./constants";

const CLIENT_AUDIO_JOB_ID =
  /^aj_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** True only for audio job ids this client minted; the same rule as the video id. */
export function isClientAudioJobId(id: string): boolean {
  return (
    id.startsWith(CLIENT_AUDIO_JOB_ID_PREFIX) && CLIENT_AUDIO_JOB_ID.test(id)
  );
}
