import { expect, test } from "bun:test";
import { appFromOrigin } from "./appFromOrigin";

test("the configured installation takes precedence over unrelated local applications", () => {
  for (const port of [4321, 4322, 5321, 5322, 8441, 8442]) {
    const origin = `http://127.0.0.1:${port}`;
    expect(appFromOrigin(origin)).toBe("other");
    expect(appFromOrigin(origin, origin)).toBe("muse");
  }
  expect(appFromOrigin("https://media.example", "https://media.example")).toBe(
    "muse"
  );
});

test("Muse defaults, other applications and scripts keep distinct usage labels", () => {
  expect(appFromOrigin("http://127.0.0.1:4323")).toBe("muse");
  expect(appFromOrigin("http://muse.localhost:8088")).toBe("muse");
  expect(appFromOrigin("http://editor.localhost:8088")).toBe("other");
  expect(appFromOrigin(null)).toBe("script");
});
