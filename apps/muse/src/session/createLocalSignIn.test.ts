import { afterEach, expect, jest, mock, test } from "bun:test";
import { SIGN_IN_REQUEST_MS } from "./constants";
import { createLocalSignIn, type LocalSignInResult } from "./createLocalSignIn";
import { jsonResponse } from "./fixtures/fakeSessionServer";
import type { FetchFn } from "./types";

afterEach(() => {
  jest.useRealTimers();
});

function attempt(fetchFn: FetchFn, signal = new AbortController().signal) {
  const reload = mock(() => undefined);
  const assign = mock((_url: string) => undefined);
  const auth = createLocalSignIn({
    fetchFn,
    href: () => "http://localhost:4323/flow",
    idle: async () => ({ failed: false }),
    tabPersonId: () => null,
    reload,
    assign,
  });
  const result = auth.submit(
    { username: "test", password: "example local password", rememberMe: false },
    signal,
    { skipSave: true }
  );
  return { result, reload, assign };
}

test("a successful status alone cannot open a session and errors stay actionable", async () => {
  const cases = [
    [200, "failed"],
    [400, "invalid"],
    [403, "invalid-setup"],
    [429, "limited"],
    [503, "failed"],
  ] satisfies [number, LocalSignInResult][];
  for (const [status, error] of cases) {
    const { result, assign, reload } = attempt(async () =>
      jsonResponse(status, { ok: false })
    );
    expect(await result).toBe(error);
    expect(assign).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  }
});

test("a stalled or canceled sign-in aborts the request and never navigates", async () => {
  jest.useFakeTimers();
  for (const cancel of [true, false]) {
    const controller = new AbortController();
    const abort = mock(() => undefined);
    const { result, assign, reload } = attempt((_url, init) => {
      init?.signal?.addEventListener("abort", abort);
      return new Promise<Response>(() => undefined);
    }, controller.signal);
    jest.advanceTimersByTime(SIGN_IN_REQUEST_MS - 1);
    expect(abort).not.toHaveBeenCalled();
    if (cancel) {
      controller.abort();
    } else {
      jest.advanceTimersByTime(1);
    }
    expect(await result).toBe("failed");
    expect(abort).toHaveBeenCalledTimes(1);
    expect(assign).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  }
});
