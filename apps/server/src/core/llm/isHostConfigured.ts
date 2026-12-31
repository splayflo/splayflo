import type { HostId } from "@splayflo/models";
import { HOST_API_KEY_ENV } from "./constants";

export function isHostConfigured(host: HostId): boolean {
  const value = process.env[HOST_API_KEY_ENV[host]];
  return Boolean(value?.trim());
}
