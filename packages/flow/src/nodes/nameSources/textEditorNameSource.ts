import type { NameSourceFn } from "./types";

export const textEditorNameSource: NameSourceFn = (node) => {
  const value = typeof node.data.value === "string" ? node.data.value : "";
  return value.trim() === "" ? null : { text: value };
};
