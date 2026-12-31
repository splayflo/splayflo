import type { Version } from "../VersionPicker.types";

export function findVersionIndex(
  versions: Version[],
  value: Version["id"]
): number {
  const index = versions.findIndex((version) => version.id === value);
  return index === -1 ? 0 : index;
}
