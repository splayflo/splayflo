import { isRecord } from "@/utils/isRecord";
import { CHAT_DEFAULT_MODEL_REF, CHAT_DEFAULT_SETTINGS } from "./constants";
import type { ChatNodeData } from "./types";

function stringEntries(value: Record<string, unknown>): Record<string, string> {
  const entries: Record<string, string> = {};
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === "string") {
      entries[key] = item;
    }
  }
  return entries;
}

/** A chat node's data with every field read or defaulted; a value of the wrong type reads as its default. */
export function readChatNodeData(data: unknown): ChatNodeData {
  const value = isRecord(data) ? data : {};
  const savedModelRef =
    typeof value.modelRef === "string" ? value.modelRef : "";
  return {
    kind: typeof value.kind === "string" ? value.kind : "",
    ...(typeof value.name === "string" ? { name: value.name } : {}),
    ...(typeof value.nameCleared === "boolean"
      ? { nameCleared: value.nameCleared }
      : {}),
    modelRef: savedModelRef || CHAT_DEFAULT_MODEL_REF,
    settings: isRecord(value.settings)
      ? stringEntries(value.settings)
      : CHAT_DEFAULT_SETTINGS,
    contextPrompt:
      typeof value.contextPrompt === "string" ? value.contextPrompt : "",
    promptLinks: isRecord(value.promptLinks)
      ? stringEntries(value.promptLinks)
      : {},
    draft: typeof value.draft === "string" ? value.draft : "",
  };
}
