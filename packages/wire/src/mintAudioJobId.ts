import { CLIENT_AUDIO_JOB_ID_PREFIX } from "./constants";

export function mintAudioJobId(): string {
  return `${CLIENT_AUDIO_JOB_ID_PREFIX}${crypto.randomUUID()}`;
}
