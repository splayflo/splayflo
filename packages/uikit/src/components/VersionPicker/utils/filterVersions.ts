import type { Version } from "../VersionPicker.types";
import { formatVersionId } from "./formatVersionId";

export function filterVersions(versions: Version[], query: string): Version[] {
  const q = query.trim().toLowerCase();
  if (q === "") {
    return versions;
  }
  return versions.filter((version) => {
    const haystack = [
      formatVersionId(version.displayId ?? version.id),
      version.label ?? "",
      version.tag ?? "",
      version.timestamp,
      version.details?.model ?? "",
      version.details?.host ?? "",
      version.details?.operation ?? "",
    ]
      .join("\n")
      .toLowerCase();
    return haystack.includes(q);
  });
}
