import { expect, spyOn, test } from "bun:test";
import { logEvent } from "./logEvent";
import { serverLogger } from "./logger";

test("application messages keep their channels and omit the request query", () => {
  const request = new Request("https://example.invalid/text?view=preview", {
    method: "POST",
  });
  const info = spyOn(console, "info").mockImplementation(() => {});
  const error = spyOn(console, "error").mockImplementation(() => {});
  const stdout = spyOn(console, "log").mockImplementation(() => {});
  try {
    serverLogger.info(request, "Generating text");
    serverLogger.error(request, "Generation failed", { error: "No response" });
    logEvent("WARNING", "Event delayed");
    expect(info).toHaveBeenCalledTimes(1);
    expect(info).toHaveBeenCalledWith(
      expect.stringMatching(/^\S+ INFO POST \/text Generating text$/)
    );
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(
      expect.stringMatching(
        /^\S+ ERROR POST \/text Generation failed \{"error":"No response"\}$/
      )
    );
    expect(stdout).toHaveBeenCalledTimes(1);
    expect(stdout).toHaveBeenCalledWith(
      expect.stringMatching(/^\S+ WARNING Event delayed$/)
    );
  } finally {
    info.mockRestore();
    error.mockRestore();
    stdout.mockRestore();
  }
});
