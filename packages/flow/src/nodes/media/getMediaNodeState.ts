import { toMediaRef } from "@/assets/toMediaRef";
import type { MediaRef } from "@/assets/types";
import { isRecord } from "@/utils/isRecord";

export type MediaNodeDataState = {
  media: MediaRef | null;
};

export function getMediaNodeState(data: unknown): MediaNodeDataState {
  if (!isRecord(data)) {
    return { media: null };
  }
  return { media: toMediaRef(data.media ?? data.image) ?? null };
}
