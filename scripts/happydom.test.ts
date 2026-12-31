import { describe, expect, jest, test } from "bun:test";
import { notifyManager } from "@tanstack/react-query";
import { workspaces } from "../package.json";
import { BROWSER_WORKSPACES } from "./registerDomForUiTests";
import "./happydom";

test("only shipped browser workspaces get DOM globals by default", () => {
  const missing = BROWSER_WORKSPACES.filter((path) => !workspaces.includes(path));
  expect(missing).toEqual([]);
  expect(BROWSER_WORKSPACES).toContain("apps/muse");
  expect(BROWSER_WORKSPACES).not.toContain("apps/server");
});

test("TanStack Query schedules notifications as microtasks", async () => {
  let notified = false;
  notifyManager.schedule(() => {
    notified = true;
  });
  expect(notified).toBe(false);
  await Promise.resolve();
  expect(notified).toBe(true);
});

// happy-dom before 20.11.2 held each MutationObserver's report callback only
// through a WeakRef, so the first garbage collection silently detached every
// observer. ProseMirror reads typed text through a MutationObserver: after a
// GC, an edit to a Tiptap field never became a transaction, and the
// LlmNode prompt-edit tests failed on whichever run the collector got to
// first — more often under `--parallel` load.
describe("happy-dom MutationObserver", () => {
  test("still reports mutations after a garbage collection", async () => {
    const target = document.createElement("div");
    document.body.append(target);
    const records: MutationRecord[] = [];
    const observer = new MutationObserver((batch) => {
      records.push(...batch);
    });
    observer.observe(target, { childList: true, subtree: true });

    Bun.gc(true);
    target.textContent = "typed";
    await Promise.resolve();

    expect(records.some((record) => record.type === "childList")).toBe(true);
    observer.disconnect();
    target.remove();
  });
});

// Web Animations says cancel() rejects the `finished` promise with an
// AbortError and marks that promise handled, because nobody is obliged to
// listen to it. happy-dom 20.12+ skips the second step, and Motion uses WAAPI
// as soon as `Element.prototype.animate` exists: every animation interrupted
// mid-flight (an overlay closing while it opens, a hover card re-targeting)
// became an unhandled rejection that failed whichever test was running.
describe("happy-dom Animation", () => {
  test("canceling a running animation leaves no unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const record = (reason: unknown) => {
      unhandled.push(reason);
    };
    process.on("unhandledRejection", record);
    const target = document.createElement("div");
    document.body.append(target);

    const animation = target.animate([{ opacity: 0 }, { opacity: 1 }], 1000);
    const { finished } = animation;
    animation.cancel();
    await Bun.sleep(0);

    process.off("unhandledRejection", record);
    target.remove();
    expect(unhandled).toEqual([]);
    await expect(finished).rejects.toMatchObject({ name: "AbortError" });
  });
});

// Bun builds an expect() failure message by printing the received value in
// full, and a happy-dom node reaches its window, its document and every other
// node. One failed `expect(element).toBeNull()` built a ~90 MB message in
// ~1.5 s on an idle machine, so a waitFor polling such an assertion stalled
// for seconds per check and timed out under `--parallel` load.
describe("happy-dom nodes in assertion messages", () => {
  test("a failed assertion on an element prints its markup, not its object graph", () => {
    const target = document.createElement("section");
    target.setAttribute("aria-label", "Confirm delete");
    target.textContent = "Confirm delete";
    document.body.append(target);

    let message = "";
    try {
      expect(target).toBeNull();
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    target.remove();

    expect(message).toContain('<section aria-label="Confirm delete">');
    expect(message.length).toBeLessThan(10_000);
  });
});

// happy-dom runs every 0 ms timeout of a window through one shared timer,
// created by the first 0 ms timeout and cleared when it fires. Bun's fake
// timers capture that timer too, and `jest.useRealTimers()` drops the fake
// timers still pending, so a batch opened under fake timers never fires:
// every later 0 ms timeout in the window joins it and waits forever. Motion's
// one-time linear() easing probe opens such a batch (a zero-length
// `element.animate`), and TextEditorFlowNode.syncClaims hung from its second
// test on.
//
// A strand is permanent for the window, and the shim stays in its stranded
// mode for the rest of the file. So the batching guard runs first, before any
// strand, and this file holds exactly one strand test, last of all: a second
// one would start already stranded and could not fail. The strand test goes
// through `element.animate`, which calls setTimeout on happy-dom's window
// object, and then waits on the global setTimeout, so it fails if either copy
// is left unwrapped or the strand goes undetected.
describe("happy-dom 0 ms timeouts across a fake-timer switch", () => {
  test("under fake timers, 0 ms timeouts still share one batch", () => {
    jest.useFakeTimers();
    const order: string[] = [];
    window.setTimeout(() => order.push("first 0 ms"), 0);
    window.setTimeout(() => order.push("1 ms"), 1);
    window.setTimeout(() => order.push("second 0 ms"), 0);
    jest.advanceTimersByTime(1);
    jest.useRealTimers();

    // Unbatched, Bun runs the three in the order they were set.
    expect(order).toEqual(["first 0 ms", "second 0 ms", "1 ms"]);
  });

  test("a zero-length animation started under fake timers strands no later 0 ms timeout", async () => {
    jest.useFakeTimers();
    document.createElement("div").animate({ opacity: 0 }, {});
    jest.useRealTimers();

    const fired = await new Promise<boolean>((resolve) => {
      window.setTimeout(() => resolve(true), 0);
      Bun.sleep(100).then(() => resolve(false));
    });

    expect(fired).toBe(true);
  });
});
