import { VERSIONED_OUTPUT_KINDS } from "./versionedOutputKinds.constants";

export function isVersionedOutputKind(kind: string | undefined): boolean {
  return kind !== undefined && VERSIONED_OUTPUT_KINDS.includes(kind);
}
