import { expect, test } from "bun:test";
import { appendMediaPart } from "./appendMediaPart";

test("multipart media retains repeated parts, MIME and bytes without the original names", async () => {
  const form = new FormData();
  appendMediaPart(
    form,
    "files",
    new File([Uint8Array.of(0, 255)], "local.webp", {
      type: "image/webp",
    })
  );
  appendMediaPart(form, "files", new Blob(["abc"], { type: "image/png" }));
  const parts = await new Request("http://localhost", {
    method: "POST",
    body: form,
  }).formData();
  const [first, second] = parts.getAll("files");
  if (
    !(first && second) ||
    typeof first === "string" ||
    typeof second === "string"
  ) {
    throw new Error("Missing file parts");
  }
  expect(first.name).not.toBe("local.webp");
  expect(first.type).toBe("image/webp");
  expect([...new Uint8Array(await first.arrayBuffer())]).toEqual([0, 255]);
  expect(second.type).toBe("image/png");
  expect(await second.text()).toBe("abc");
});
