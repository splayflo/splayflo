import type { ModelCatalogState } from "@splayflo/flow";
import type { providerCatalogRows } from "./providerCatalogRows";

type DefaultRow = Pick<
  ReturnType<typeof providerCatalogRows>[number],
  "defaults" | "status"
>;
const list = new Intl.ListFormat("en-US");
const helpers = {
  nameText: "text naming",
  nameImage: "image naming",
  findObjects: "Find objects",
  replace: "Replace",
};

/** Explain only the defaults the current catalog can verify. Sample rows do not describe live access. */
export function providerCatalogNotes(
  access: ModelCatalogState["access"],
  rows: readonly DefaultRow[],
  samples: boolean
) {
  if (!access) {
    return [];
  }
  const notes: string[] = [];
  if (samples) {
    notes.push(
      "To check live availability, turn off Mock LLM in Canvas settings under System Settings. Live runs may cost money."
    );
  } else {
    const missing = new Set(
      rows
        .filter((row) => row.status === "Not connected")
        .flatMap((row) => row.defaults)
    );
    if (missing.size) {
      notes.push(
        `The ${list.format(missing)} ${missing.size === 1 ? "default needs" : "defaults need"} a provider.`
      );
    }
  }
  const off: string[] = [];
  const invalid: string[] = [];
  for (const action of [
    "nameText",
    "nameImage",
    "findObjects",
    "replace",
  ] satisfies (keyof typeof helpers)[]) {
    if (!access.live.includes(action === "replace" ? "image" : "text")) {
      continue;
    }
    const status = access.status[action];
    if (status === "off") {
      off.push(helpers[action]);
    }
    if (status === "invalid") {
      invalid.push(helpers[action]);
    }
  }
  if (off.length) {
    notes.push(`Server settings disable ${list.format(off)}.`);
  }
  if (invalid.length) {
    notes.push(
      `${access.owner ? "Check the server settings" : "Ask the owner to check the settings"} for ${list.format(invalid)}.`
    );
  }
  return notes;
}
