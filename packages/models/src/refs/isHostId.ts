import { HOST_IDS } from "../constants";
import type { HostId } from "../types";

export function isHostId(value: string): value is HostId {
  return HOST_IDS.some((id) => id === value);
}
