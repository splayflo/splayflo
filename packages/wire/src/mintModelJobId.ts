import { CLIENT_MODEL_JOB_ID_PREFIX } from "./constants";

export function mintModelJobId(): string {
  return `${CLIENT_MODEL_JOB_ID_PREFIX}${crypto.randomUUID()}`;
}
