import { expect, spyOn, test } from "bun:test";
import { MODEL_CATALOG_VERSION } from "@splayflo/models";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import {
  $modelCatalog,
  $modelCatalogRefresh,
  OFFLINE_MODELS,
  refreshModelCatalog,
} from "@/stores/modelCatalog";
import { canOfferSamples } from "../canOfferSamples";
import { defaultModelForModality } from "../defaultModelForModality";
import { modelAccessIssue } from "../modelAccessIssue";
import { modelCreationIssue } from "../modelCreationIssue";
import { modelRecoveryAction } from "../modelRecoveryAction";
import { useModelCatalog } from "./useModelCatalog";

test("the canvas and the run guard use the same provider status, including partial failures and recovery", async () => {
  const prior = $modelCatalog.get();
  const previousRefresh = $modelCatalogRefresh.get();
  const host = document.createElement("div");
  const root = createRoot(host);
  let mode = "mock-only";
  let sampleRequests = 0;
  let releaseImage = () => {};
  const waitForImage = new Promise<void>((resolve) => {
    releaseImage = resolve;
  });
  const origin = "http://local.invalid";
  const editor = "kie:nano-banana-2-1";
  const images = OFFLINE_MODELS.filter((model) => model.id === editor);
  const request = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      async (input: RequestInfo | URL) => {
        const url = new URL(
          input instanceof Request ? input.url : String(input)
        );
        if (url.origin !== origin || url.pathname !== "/api/llm/models") {
          throw new Error("Unexpected catalog path");
        }
        const query = url.searchParams;
        const text = query.get("outputModality") === "text";
        if (!text) {
          await waitForImage;
        }
        if (query.get("mock") === "true") {
          sampleRequests++;
        }
        if (
          mode === "outage" ||
          ((mode === "partial" || mode === "noProviderPartial") && text)
        ) {
          return new Response(null, { status: 503 });
        }
        return Response.json({
          catalogVersion: MODEL_CATALOG_VERSION,
          models: text ? [] : images,
          initialModel: text ? undefined : editor,
          hosts: [],
          providerMode:
            mode === "partial" || (mode === "mixed" && text)
              ? "configured"
              : mode === "mixed" || mode === "noProviderPartial"
                ? "mock-only"
                : mode,
        });
      },
      {
        preconnect() {
          throw new Error("No connections in this fixture");
        },
      }
    )
  );
  const client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 } },
  });
  function Canvas({ mock = false }: { mock?: boolean }) {
    const { providerMode, isLoading } = useModelCatalog({
      baseUrl: origin,
      modalities: ["text", "image"],
      museOwner: true,
      mock,
    });
    return <output>{isLoading ? "waiting" : providerMode}</output>;
  }

  async function settled(expected: string) {
    const end = performance.now() + 2500;
    while (performance.now() < end) {
      if (host.textContent === expected && !$modelCatalog.get().isLoading) {
        break;
      }
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve())
      );
    }
    expect(host.textContent).toBe(expected);
    expect($modelCatalog.get().isLoading).toBe(false);
  }

  function show(samples: boolean) {
    flushSync(() =>
      root.render(
        <QueryClientProvider client={client}>
          <Canvas mock={samples} />
        </QueryClientProvider>
      )
    );
  }

  try {
    show(false);
    const deadline = performance.now() + 2000;
    while (
      !$modelCatalog.get().access?.live.includes("text") &&
      performance.now() < deadline
    ) {
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve())
      );
    }
    expect(modelCreationIssue("image")).toContain("Loading image");
    expect(modelCreationIssue("text")).toBeUndefined();
    expect(modelCreationIssue()).toBeUndefined();
    releaseImage();
    await settled("mock-only");
    expect(modelCreationIssue("image")).toBeUndefined();
    expect(modelAccessIssue($modelCatalog.get(), "image", "saved")).toContain(
      "No AI provider"
    );
    expect(defaultModelForModality("image")).toBe(editor);
    expect(sampleRequests).toBe(0);
    show(true);
    await settled("mock-only");
    expect($modelCatalog.get().access?.liveUnavailable).toBe(false);
    expect(sampleRequests).toBe(2);

    mode = "noProviderPartial";
    show(false);
    flushSync(refreshModelCatalog);
    await settled("mock-only");
    expect($modelCatalog.get().access?.live).toEqual(["image"]);
    expect(modelAccessIssue($modelCatalog.get(), "image", "saved")).toContain(
      "No AI provider"
    );
    expect(modelAccessIssue($modelCatalog.get(), "text", "saved")).toContain(
      "verified"
    );

    const { access } = $modelCatalog.get();
    expect(modelCreationIssue("text")).toContain("refresh");
    expect(modelCreationIssue("image")).toBeUndefined();
    expect(access?.initialModels).toEqual({ image: editor });
    expect(modelRecoveryAction(canOfferSamples(access, "text")).label).toBe(
      "Refresh models"
    );
    expect(modelRecoveryAction(canOfferSamples(access, "image")).label).toBe(
      "Use sample results"
    );

    mode = "partial";
    flushSync(refreshModelCatalog);
    await settled("configured");
    expect($modelCatalog.get().access?.live).toEqual(["image"]);
    expect(modelAccessIssue($modelCatalog.get(), "text", "saved")).toContain(
      "verified"
    );

    expect(
      modelAccessIssue($modelCatalog.get(), "image", editor, "image-references")
    ).toBeUndefined();
    mode = "outage";
    flushSync(refreshModelCatalog);
    await settled("unknown");
    expect($modelCatalog.get().access?.live).toEqual([]);

    mode = "mixed";
    const previousRequests = request.mock.calls.length;
    flushSync(refreshModelCatalog);
    await settled("unknown");
    expect(request.mock.calls.length).toBeGreaterThan(previousRequests);
    expect($modelCatalog.get().access?.live).toEqual([]);

    expect(defaultModelForModality("image")).not.toBe(editor);
    mode = "configured";
    flushSync(modelRecoveryAction(false).onClick);
    await settled("configured");
    expect(defaultModelForModality("image")).toBe(editor);
    expect($modelCatalog.get().access?.live).toEqual(["text", "image"]);
    expect(
      modelAccessIssue($modelCatalog.get(), "image", editor, "image-generation")
    ).toBeUndefined();
  } finally {
    root.unmount();
    client.clear();
    releaseImage();
    $modelCatalog.set(prior);
    $modelCatalogRefresh.set(previousRefresh);
    request.mockRestore();
  }
});
