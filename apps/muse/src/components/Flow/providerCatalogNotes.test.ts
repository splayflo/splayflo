import { expect, test } from "bun:test";
import type { ModelCatalogState } from "@splayflo/flow";
import { providerCatalogNotes } from "./providerCatalogNotes";

const access = {
  owner: true,
  live: ["text", "image"],
  status: {
    nameText: "off",
    nameImage: "off",
    findObjects: "off",
    replace: "configured",
  },
} satisfies NonNullable<ModelCatalogState["access"]>;

test("a one-key installation distinguishes missing defaults from disabled helpers", () => {
  expect(
    providerCatalogNotes(
      access,
      [
        { status: "Available", defaults: ["Image", "Replace"] },
        { status: "Not connected", defaults: ["Text"] },
        { status: "Not connected", defaults: ["Chat"] },
        { status: "No access", defaults: ["Sound"] },
        { status: "Not checked", defaults: ["Video"] },
        { status: "Not connected", defaults: [] },
      ],
      false
    )
  ).toEqual([
    "The Text and Chat defaults need a provider.",
    "Server settings disable text naming, image naming, and Find objects.",
  ]);
});

test("sample results do not imply a live connection or a missing provider", () => {
  const notes = providerCatalogNotes(
    { ...access, status: {} },
    [{ status: "Not connected", defaults: ["Text"] }],
    true
  );
  expect(notes).toHaveLength(1);
  expect(notes[0]).toContain("turn off Mock LLM");
  expect(notes[0]).toContain("may cost money");
});

test("failed refreshes drop only the actions that cannot be checked", () => {
  expect(providerCatalogNotes(undefined, [], false)).toEqual([]);
  const partial = {
    ...access,
    status: { ...access.status, replace: "invalid" },
    live: ["image"],
  } satisfies NonNullable<ModelCatalogState["access"]>;
  expect(
    providerCatalogNotes(
      partial,
      [{ status: "Not connected", defaults: ["Sound"] }],
      false
    )
  ).toEqual([
    "The Sound default needs a provider.",
    "Check the server settings for Replace.",
  ]);
  expect(providerCatalogNotes({ ...partial, owner: false }, [], false)).toEqual(
    ["Ask the owner to check the settings for Replace."]
  );
});
