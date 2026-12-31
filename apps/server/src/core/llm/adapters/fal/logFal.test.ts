import { expect, spyOn, test } from "bun:test";
import { createLoggedFalFetch } from "./createLoggedFalFetch";
import { logFal } from "./logFal";

function parseCall(line: unknown) {
  if (typeof line !== "string") {
    throw new Error("Missing log line");
  }
  const split = line.indexOf(" {");
  const fields: unknown = JSON.parse(line.slice(split + 1));
  return { message: line.slice(line.indexOf(" ") + 1, split), fields };
}

test("logs status and sizes while returning both successful and refused responses", async () => {
  const ok = new Response("ok", { headers: { "content-length": "2" } });
  const refused = new Response(null, { status: 429 });
  const request = createLoggedFalFetch(
    async (_, init) => (init?.method === "POST" ? ok : refused),
    logFal
  );
  const url = "https://example.invalid/jobs?view=preview";
  const info = spyOn(console, "info").mockImplementation(() => {});
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  try {
    expect(await request(url, { method: "POST", body: "abc" })).toBe(ok);
    expect(await request(url)).toBe(refused);
    expect(info).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(parseCall(info.mock.calls[0]?.[0])).toEqual({
      message: "INFO POST /jobs fal call",
      fields: {
        requestBytes: 3,
        responseBytes: 2,
        status: 200,
        durationMs: expect.any(Number),
      },
    });
    expect(parseCall(warn.mock.calls[0]?.[0])).toEqual({
      message: "WARNING GET /jobs fal call",
      fields: { status: 429, durationMs: expect.any(Number) },
    });
  } finally {
    info.mockRestore();
    warn.mockRestore();
  }
});

test("logging a transport failure cannot replace the original error with a URL error", async () => {
  const cause = Object.assign(new Error("No response"), { code: "Timeout" });
  const request = createLoggedFalFetch(() => Promise.reject(cause), logFal);
  const error = spyOn(console, "error").mockImplementation(() => {});
  try {
    await expect(request("relative?view=preview")).rejects.toBe(cause);
    expect(error).toHaveBeenCalledTimes(1);
    expect(parseCall(error.mock.calls[0]?.[0])).toEqual({
      message: "ERROR GET [unknown] fal call threw",
      fields: {
        error: "No response",
        name: "Error",
        code: cause.code,
        status: 0,
        durationMs: expect.any(Number),
      },
    });
  } finally {
    error.mockRestore();
  }
});
