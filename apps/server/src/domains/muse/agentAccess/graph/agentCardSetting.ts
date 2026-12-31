import { readCardSetting } from "@splayflo/flow/headless";
import { isRecord } from "@/types/typeguards";
import { AgentGraphEditError } from "./AgentGraphEditError";
import { isAgentWireValue } from "./agentWireFields";
import type { StoredValue } from "./types";

/** Reconstruct native media fields using the current canvas's upload handles. */
function bindCardMedia(
  value: StoredValue,
  replace: (token: string) => unknown,
  index: number
): unknown {
  if (Array.isArray(value)) {
    return value.map((v) => bindCardMedia(v, replace, index));
  }
  if (!isRecord(value)) {
    return value;
  }
  if (typeof value.upload === "string" && Object.keys(value).length === 1) {
    const file = replace(value.upload);
    if (file) {
      return file;
    }
    throw new AgentGraphEditError(
      "invalid_operation",
      index,
      "Supply a current upload from this canvas."
    );
  }
  const fields: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    if (
      /assetId|url|^path$|^gen$|^accepted$|^__proto__$|^constructor$|^prototype$/iu.test(
        key
      ) ||
      !isAgentWireValue(v)
    ) {
      throw new AgentGraphEditError(
        "invalid_operation",
        index,
        "Use a scoped upload for native media fields."
      );
    }
    fields[key] = bindCardMedia(v, replace, index);
  }
  return fields;
}
export function importedCardMedia(
  value: StoredValue,
  uploads: Record<string, unknown>
): StoredValue {
  if (Array.isArray(value)) {
    return value.map((v) => importedCardMedia(v, uploads));
  }
  if (!isRecord(value)) {
    return value;
  }
  if (typeof value.assetId === "string") {
    const upload = uploads[value.assetId];
    return typeof upload === "string" ? { upload } : value;
  }
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => [k, importedCardMedia(v, uploads)])
  );
}
export function nativeField(
  kind: string,
  key: string,
  state: Record<string, unknown>,
  input: StoredValue,
  index: number,
  resolve?: (t: string) => unknown
) {
  const media =
    (kind === "replace" && key === "setup") ||
    (kind === "editVideo" && key === "editAudio");
  const value = media
    ? bindCardMedia(input, (t) => resolve?.(t), index)
    : input;
  const checked = readCardSetting(kind, key, { ...state, [key]: value });
  if (
    checked.kind === "invalid" ||
    (checked.kind === "value" && !isAgentWireValue(checked.value))
  ) {
    throw new AgentGraphEditError(
      "invalid_operation",
      index,
      `Invalid ${kind} field ${key}.`
    );
  }
  return checked;
}
