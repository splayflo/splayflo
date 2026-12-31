import { expect, test } from "bun:test";
import { MARIGOLD_CONTRACT } from "@splayflo/models/contracts/models/fal/marigold";
import { createFalImagePort } from "./createFalImagePort";

// Synthetic wire examples keep this regression independent of captured schemas.
test("Marigold delivers its singular image and rejects a plural result", async () => {
  const url = "https://queue.fal.run/fal-ai/marigold-v2/requests/test";
  const file = { url: "data:image/png;base64,AQID" };
  const responses = [{ image: file, seed: 1 }, { images: [file] }];
  const port = createFalImagePort({
    apiKey: () => "unused",
    fetchFn: async (request) => {
      expect(String(request)).toBe(url);
      return Response.json(responses.shift());
    },
  });
  const { output } = MARIGOLD_CONTRACT.operations[0];
  const signal = new AbortController().signal;
  const result = await port.result(url, signal, output);
  if (!result.ok) {
    throw new Error(result.error);
  }
  expect(result.mediaType).toBe("image/png");
  expect(await new Response(result.stream).bytes()).toEqual(
    Uint8Array.of(1, 2, 3)
  );
  expect(await port.result(url, signal, output)).toMatchObject({
    ok: false,
    code: "missing",
  });
  expect(responses).toHaveLength(0);
});
