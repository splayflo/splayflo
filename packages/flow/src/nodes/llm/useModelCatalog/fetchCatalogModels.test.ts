import { expect, test } from "bun:test";
import { MODEL_CATALOG_VERSION } from "@splayflo/models";
import { OFFLINE_MODELS } from "@/stores/modelCatalog";
import { fetchCatalogModels } from "./fetchCatalogModels";

test("provider mode comes from the server, independent of discovery hosts and the browser choice", async () => {
  const catalog = (mode: unknown, mock = false) =>
    fetchCatalogModels(
      "",
      "text",
      async (url) => {
        expect(String(url)).toBe(
          `/api/llm/models?outputModality=text${mock ? "&mock=true" : ""}`
        );
        return Response.json({
          catalogVersion: MODEL_CATALOG_VERSION,
          models: [],
          hosts: [{ id: "vercel", stale: true, error: "offline" }],
          stale: true,
          providerMode: mode,
        });
      },
      mock
    );
  expect((await catalog("mock-only")).providerMode).toBe("mock-only");
  expect((await catalog("mock-only", true)).providerMode).toBe("mock-only");
  expect((await catalog("unconfigured")).providerMode).toBe("unconfigured");
  expect(await catalog("configured")).toMatchObject({
    providerMode: "configured",
    hosts: [],
  });
  expect((await catalog(undefined)).providerMode).toBeUndefined();
  await expect(catalog("other")).rejects.toThrow("provider mode");
});

test("new cards can only use defaults listed for their own output", async () => {
  const ref = "vercel:openai/gpt-6.2-sol";
  const editor = "kie:nano-banana-2-1";
  const catalog = (
    output: "image" | "text",
    settings: Record<string, unknown>
  ) =>
    fetchCatalogModels("", output, async () =>
      Response.json({
        catalogVersion: MODEL_CATALOG_VERSION,
        models: OFFLINE_MODELS.filter((m) => m.id === ref || m.id === editor),
        ...settings,
      })
    );
  expect(
    (await catalog("text", { initialChatModel: ref })).initialChatModel
  ).toBe(ref);
  await expect(catalog("image", { initialModel: ref })).rejects.toThrow(
    "default"
  );
  await expect(catalog("text", { initialModel: "unknown" })).rejects.toThrow(
    "default"
  );
  await expect(catalog("image", { initialChatModel: editor })).rejects.toThrow(
    "default"
  );
  await expect(catalog("image", { initialModel: 42 })).rejects.toThrow(
    "default"
  );
});
