import { describe, expect, test } from "bun:test";
import { JOB_KEY_PREFIX } from "./constants";
import { encodeJobKey } from "./encodeJobKey";

describe("encodeJobKey", () => {
  test("prefixes every key", () => {
    expect(encodeJobKey("vj_abc").startsWith(JOB_KEY_PREFIX)).toBe(true);
  });

  test("emits only base64url characters for ids containing / and ..", () => {
    const key = encodeJobKey("openrouter/../gen-123");
    expect(key.slice(JOB_KEY_PREFIX.length)).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  test("encodes non-ASCII as UTF-8 bytes, not code units", () => {
    // "é" is two UTF-8 bytes; a code-unit encoder would emit one.
    expect(encodeJobKey("é")).toBe("j_w6k");
  });
});
