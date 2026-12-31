import { FAL_QUEUE_BASE_URL } from "./constants";

export function isFalQueueUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.origin === FAL_QUEUE_BASE_URL;
  } catch {
    return false;
  }
}
