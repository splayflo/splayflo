import {
  mintAudioJobId,
  mintImageJobId,
  mintModelJobId,
  mintVideoJobId,
} from "@splayflo/wire";
import type { MediaJobModality } from "@/nodes/llm/types";

/** A fresh client-minted id for a job of this kind: `ij_`, `vj_` or `mj_`. */
export function mintJobId(modality: MediaJobModality): string {
  if (modality === "audio") {
    return mintAudioJobId();
  }
  if (modality === "image") {
    return mintImageJobId();
  }
  return modality === "model" ? mintModelJobId() : mintVideoJobId();
}
