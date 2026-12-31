import { expect, spyOn, test } from "bun:test";
import { openRouterProvider } from "./index";

test("text and chat identify the app without attributing a local installation to a repository", async () => {
  const prior = process.env.OPENROUTER_API_KEY;
  const seen: {
    title: string | null;
    referral: boolean;
    streaming: boolean;
  }[] = [];
  const stub = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
        const request =
          input instanceof Request
            ? new Request(input, init)
            : new Request(String(input), init);
        const streaming = /"stream"\s*:\s*true/.test(await request.text());
        seen.push({
          title: request.headers.get("X-Title"),
          referral:
            request.headers.has("HTTP-Referer") ||
            request.headers.has("Referer"),
          streaming,
        });
        const base = { id: "local", created: 1, model: "test/fixture" };
        const message = { role: "assistant", content: "sample" };
        if (streaming) {
          const chunk = {
            ...base,
            object: "chat.completion.chunk",
            choices: [{ index: 0, delta: message, finish_reason: "stop" }],
          };
          return new Response(
            `data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`,
            { headers: { "Content-Type": "text/event-stream" } }
          );
        }
        return Response.json({
          ...base,
          object: "chat.completion",
          choices: [{ index: 0, message, finish_reason: "stop" }],
        });
      },
      {
        preconnect() {
          throw new Error("No connections in this fixture");
        },
      }
    )
  );
  try {
    process.env.OPENROUTER_API_KEY = "local-fixture";
    const call = { model: "test/fixture", prompt: "fixture" }; // Synthetic model. No remote transport.
    expect((await openRouterProvider.generateText(call)).text).toBe("sample");
    const stream = await openRouterProvider.streamText({
      ...call,
      contractRoute: {
        host: "openrouter",
        acceptsImages: false,
        policy: { kind: "pinned", provider: "fixture" },
      },
    });
    const chunks: string[] = [];
    for await (const part of stream) {
      if (part.type === "error") {
        throw new Error(part.message);
      }
      if (part.type === "text") {
        chunks.push(part.text);
      }
    }
    expect(chunks.join("")).toBe("sample");
    expect(seen).toEqual([
      { title: "SplayFlo", referral: false, streaming: false },
      { title: "SplayFlo", referral: false, streaming: true },
    ]);
  } finally {
    stub.mockRestore();
    if (prior === undefined) {
      Reflect.deleteProperty(process.env, "OPENROUTER_API_KEY");
    } else {
      process.env.OPENROUTER_API_KEY = prior;
    }
  }
});
