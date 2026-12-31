import { isRecord } from "@/utils/isRecord";

export type BlobLike = {
  arrayBuffer: () => Promise<ArrayBuffer>;
  type: string;
};

export function isBlobLike(value: unknown): value is BlobLike {
  return (
    isRecord(value) &&
    typeof value.arrayBuffer === "function" &&
    typeof value.type === "string"
  );
}
