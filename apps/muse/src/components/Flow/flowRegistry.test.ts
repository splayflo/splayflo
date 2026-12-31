import { expect, test } from "bun:test";
import {
  $modelCatalog,
  createTransientFlowStorage,
  type ModelCatalogState,
} from "@splayflo/flow";
import type { LlmModality } from "@splayflo/models";
import { createMuseFlowRegistry } from "./flowRegistry";

test("new cards read the current catalog at creation while earlier choices stay intact", () => {
  const prior = $modelCatalog.get();
  const local = createTransientFlowStorage({
    snapshot: { nodes: [], edges: [], viewport: null },
  });
  try {
    $modelCatalog.set({
      ...prior,
      isLoading: true,
      access: { owner: true, live: [], status: {} },
    });
    const { definitions } = createMuseFlowRegistry({
      media: local.storage.media,
    });
    for (const [kind, modality] of Object.entries({
      llmText: "text",
      chat: "text",
      llmImage: "image",
      llmVideo: "video",
      llmAudio: "audio",
    } satisfies Record<string, LlmModality>)) {
      expect(definitions.get(kind)?.initialModelModality).toBe(modality);
    }
    const ready = {
      owner: true,
      live: ["text", "image", "audio", "video"],
      status: {},
      initialModels: {
        text: "openrouter:openai/gpt-6-luna",
        chat: "vercel:deepseek/deepseek-v4.1-flash",
        image: "kie:nano-banana-2-1",
        video: "kie:grok-imagine-video-1-5-preview",
        audio: "kie:ai-music-api/sounds",
      },
    } satisfies ModelCatalogState["access"];
    $modelCatalog.set({ ...prior, access: ready, isLoading: false });
    const image = definitions.get("llmImage")?.createState();
    expect(image?.modelRef).toBe("kie:nano-banana-2-1");
    expect(definitions.get("llmVideo")?.createState().modelRef).toBe(
      "kie:grok-imagine-video-1-5-preview"
    );
    const sound = definitions.get("llmAudio");
    expect(sound?.createState()).toMatchObject({
      modelRef: "kie:ai-music-api/sounds",
      sunoMusicStyle: "",
      sunoSoundsDescription: "",
    });
    expect(sound?.pickerPresets?.[0]?.createState().modelRef).toBe(
      "kie:ai-music-api/generate"
    );
    expect(definitions.get("llmText")?.createState().modelRef).toBe(
      "openrouter:openai/gpt-6-luna"
    );
    expect(definitions.get("chat")?.createState()).toMatchObject({
      modelRef: "vercel:deepseek/deepseek-v4.1-flash",
      settings: {},
    });
    $modelCatalog.set({
      ...prior,
      access: { ...ready, initialModels: { image: "kie:minimax-h3-image" } },
    });
    expect(definitions.get("llmImage")?.createState().modelRef).toBe(
      "kie:minimax-h3-image"
    );
    expect(image?.modelRef).toBe("kie:nano-banana-2-1");
  } finally {
    $modelCatalog.set(prior);
    local.dispose();
  }
});
