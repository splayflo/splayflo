import { toMediaRef } from "@/assets/toMediaRef";
import type { CollectionItem } from "@/collections/types";

export function selectItemLabel(item: CollectionItem): string {
  const image = toMediaRef(item.payload);
  const version =
    item.versionNumber === undefined ? undefined : `v${item.versionNumber}`;
  const name = item.sequence?.label || image?.name || "Image";
  return version ? `${name} · ${version}` : name;
}
