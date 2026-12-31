import type { Version } from "../VersionPicker.types";

export function formatVersionId(id: Version["id"]): string {
  return typeof id === "number" ? `v${id}` : id;
}
