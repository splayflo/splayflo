import { MULTIPART_FRAMING_BYTES } from "@/nodes/llm/constants";
import { requestBodySize } from "@/nodes/llm/requestBodySize";

export type RunGaugeReading = {
  bytes: number;
  maxBytes: number;
  pictures: number;
  maxPictures: number;
  pending: number;
  overSize: boolean;
  overPictures: boolean;
};

/**
 * How full a run is: its size (the manifest, its files and the multipart
 * framing, the sum Run checks) against the operation's request cap, and its
 * pictures against the model's count.
 */
export function readRunGauge(input: {
  manifest: unknown;
  fileSizes: readonly number[];
  maxBytes: number;
  pictures: number;
  maxPictures: number;
  pending: number;
}): RunGaugeReading {
  const bytes =
    requestBodySize(input.manifest, input.fileSizes) + MULTIPART_FRAMING_BYTES;
  return {
    bytes,
    maxBytes: input.maxBytes,
    pictures: input.pictures,
    maxPictures: input.maxPictures,
    pending: input.pending,
    overSize: bytes > input.maxBytes,
    overPictures: input.pictures > input.maxPictures,
  };
}
