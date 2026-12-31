import { canonicalizeJson } from "@splayflo/models/contracts/canonicalizeJson";
import type { Evidence } from "@splayflo/models/contracts/types";
import { isClosedRecord } from "./isClosedRecord";
import { isContractDate } from "./isContractDate";
import { isStringSet } from "./isStringSet";
export function isEvidence(value: unknown): value is Evidence {
  if (
    !isClosedRecord(value, [
      "id",
      "kind",
      "sourceUrl",
      "observedOn",
      "responseSha256",
      "facts",
      "sections",
      "paths",
    ]) ||
    typeof value.id !== "string" ||
    value.id.trim().length === 0
  ) {
    return false;
  }
  if (value.facts !== undefined) {
    try {
      canonicalizeJson(value.facts);
    } catch {
      return false;
    }
  }
  if (value.kind === "application-source") {
    return (
      isClosedRecord(value, ["id", "kind", "paths", "facts"]) &&
      isStringSet(value.paths) &&
      value.paths.length > 0 &&
      value.facts !== undefined
    );
  }
  if (
    typeof value.sourceUrl !== "string" ||
    !/^https?:\/\/[^\s]+$/.test(value.sourceUrl) ||
    !isContractDate(value.observedOn)
  ) {
    return false;
  }
  return value.kind === "provider-schema"
    ? isClosedRecord(value, [
        "id",
        "kind",
        "sourceUrl",
        "observedOn",
        "responseSha256",
        "facts",
      ]) &&
        typeof value.responseSha256 === "string" &&
        /^[0-9a-f]{64}$/.test(value.responseSha256) &&
        value.facts !== undefined
    : value.kind === "provider-docs" &&
        isClosedRecord(value, [
          "id",
          "kind",
          "sourceUrl",
          "observedOn",
          "sections",
          "facts",
        ]) &&
        isStringSet(value.sections) &&
        value.sections.length > 0;
}
