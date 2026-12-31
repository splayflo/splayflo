import { describe, expect, test } from "bun:test";
import { fetchFalMedia } from "./fetchFalMedia";

const FILE = "https://fal.media/files/image.png";
const signal = new AbortController().signal;

describe("fal result destinations", () => {
  test("follows relative and approved redirects using only credential-free GETs", async () => {
    const calls: string[] = [];
    const inits: (RequestInit | undefined)[] = [];
    const redirects = [
      new Response("moved", { status: 301, headers: { location: "./next" } }),
      new Response("moved", {
        status: 307,
        headers: { location: "https://v3.fal.media/image" },
      }),
      new Response("moved", {
        status: 308,
        headers: { location: "https://v3b.fal.media/files/image?part=1" },
      }),
    ];
    const result = await fetchFalMedia(
      async (input, init) => {
        calls.push(String(input));
        inits.push(init);
        return redirects[calls.length - 1] ?? new Response("image");
      },
      FILE,
      signal
    );
    expect(calls).toEqual([
      FILE,
      "https://fal.media/files/next",
      "https://v3.fal.media/image",
      "https://v3b.fal.media/files/image?part=1",
    ]);
    for (const init of inits) {
      expect(init).toEqual({
        signal,
        method: "GET",
        redirect: "manual",
        credentials: "omit",
      });
    }
    expect(redirects.every((response) => response.bodyUsed)).toBe(true);
    if (!result.ok) {
      throw new Error(result.error);
    }
    expect(await result.response.text()).toBe("image");
  });

  test("checks the initial URL and every subsequent destination", async () => {
    for (const url of [
      "https://unlisted.example/file",
      "http://v3.fal.media/file",
      "https://v3.fal.media:8443/file",
      "https://user@fal.media/file",
      "https://v3.fal.media.example/file",
    ]) {
      let calls = 0;
      const fetchFn = async () => {
        calls++;
        return new Response(null, {
          status: 303,
          headers: { location: url },
        });
      };
      expect(await fetchFalMedia(fetchFn, url, signal)).toMatchObject({
        ok: false,
        code: "failed",
      });
      expect(calls).toBe(0);
      expect(await fetchFalMedia(fetchFn, FILE, signal)).toMatchObject({
        ok: false,
        code: "failed",
      });
      expect(calls).toBe(1);
    }
  });

  test("stops at three redirects and rejects a missing location or implicit redirect", async () => {
    let calls = 0;
    const repeated = await fetchFalMedia(
      async () => {
        calls++;
        return new Response(null, { status: 302, headers: { location: FILE } });
      },
      FILE,
      signal
    );
    expect(repeated).toMatchObject({ ok: false, code: "failed" });
    expect(calls).toBe(4);
    const followed = new Response("unexpected");
    Object.defineProperty(followed, "redirected", { value: true });
    for (const response of [new Response("moved", { status: 302 }), followed]) {
      const result = await fetchFalMedia(async () => response, FILE, signal);
      expect(result).toMatchObject({ ok: false, code: "failed" });
      expect(response.bodyUsed).toBe(true);
    }
  });

  test("an abort between hops releases the response without another GET", async () => {
    const controller = new AbortController();
    const response = new Response("moved", {
      status: 302,
      headers: { location: "./next" },
    });
    let calls = 0;
    const result = await fetchFalMedia(
      async () => {
        calls++;
        controller.abort();
        return response;
      },
      FILE,
      controller.signal
    );
    expect(calls).toBe(1);
    expect(response.bodyUsed).toBe(true);
    expect(result).toMatchObject({ ok: false, code: "retryable" });
  });
});
