import { expect, test } from "bun:test";
import type { ModelCatalogState } from "@splayflo/flow";
import {
  approvedFallbackModels,
  type ModelSummary,
  REVIEWED_CONTRACTS,
} from "@splayflo/models";
import { providerCatalogRows } from "./providerCatalogRows";

const editor = "kie:nano-banana-2-1";
const chat = "vercel:openai/gpt-6.2-sol";
const fal = "fal:openai/gpt-image-2.6/flare";
const fixtures = approvedFallbackModels(REVIEWED_CONTRACTS).filter((model) =>
  [
    editor,
    chat,
    fal,
    "kie:ai-music-api/generate",
    "anthropic:claude-haiku-5-5",
  ].includes(model.id)
);
const catalog: ModelCatalogState = {
  models: fixtures,
  isLoading: false,
  isStale: false,
  hosts: ["kie"],
  access: {
    owner: true,
    live: ["image", "text", "audio"],
    initialModels: { image: editor, chat },
    status: {},
  },
};

test("a model list cannot turn samples or bundled entries into live availability", () => {
  for (const mode of ["mock-only", "unconfigured"] satisfies (
    | "mock-only"
    | "unconfigured"
  )[]) {
    const rows = providerCatalogRows(catalog, mode, false);
    expect(rows).toHaveLength(4);
    expect(
      rows.every((r) => r.status === "Not connected" && !r.available)
    ).toBe(true);
    expect(
      providerCatalogRows(catalog, mode, true).every(
        (r) => r.status === "Sample"
      )
    ).toBe(true);
  }
  expect(
    providerCatalogRows(catalog, "unknown", true).every(
      (r) => r.status === "Not checked"
    )
  ).toBe(true);
  const partial = providerCatalogRows(
    { ...catalog, access: { owner: true, live: ["image"], status: {} } },
    "configured",
    false
  );
  expect(partial.find((r) => r.id === chat)).toMatchObject({
    status: "Not checked",
    defaults: [],
  });
  expect(partial.find((r) => r.id === editor)?.status).toBe("Available");
});

test("one provider can cover several defaults and each unavailable row keeps its own reason", () => {
  const models: ModelSummary[] = fixtures.map((m) => ({
    ...m,
    operationSummaries: m.operationSummaries?.map((op) => ({
      ...op,
      ...(m.id === editor && op.operationId === "image-references"
        ? { museActions: { replace: "default" } }
        : {}),
      availability:
        m.id === chat
          ? { state: "unavailable", reason: "person-denied" }
          : m.id === fal
            ? { state: "unavailable", reason: "host-unconfigured" }
            : { state: "available" },
    })),
  }));
  const rows = providerCatalogRows({ ...catalog, models }, "configured", false);
  expect(rows.filter((r) => r.available).map((r) => r.id)).toEqual([
    editor,
    "kie:ai-music-api/generate",
  ]);
  expect(rows.find((r) => r.id === editor)).toMatchObject({
    host: "Kie.ai",
    defaults: ["Image", "Replace"],
    status: "Available",
  });
  expect(
    rows.find((r) => r.id === "kie:ai-music-api/generate")?.defaults
  ).toEqual(["Music"]);
  expect(rows.find((r) => r.id === chat)).toMatchObject({
    vendor: "openai",
    host: "Vercel",
    status: "No access",
    defaults: ["Chat"],
    uses: [],
  });
  expect(rows.find((r) => r.id === fal)?.status).toBe("Not connected");
});
