import { jest } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { notifyManager } from "@tanstack/react-query";

GlobalRegistrator.register();

// Web Animations cancel() rejects the current `finished` promise with an
// AbortError and then sets that promise's [[PromiseIsHandled]] to true
// (https://drafts.csswg.org/web-animations-1/#canceling-an-animation-section).
// happy-dom skips the second step, so every animation Motion interrupts
// mid-flight surfaces as an unhandled rejection that fails the running test.
// Attaching a no-op handler before the rejection is that missing step; anyone
// awaiting `finished` still sees the AbortError. scripts/happydom.test.ts
// guards it.
const { cancel } = Animation.prototype;
Animation.prototype.cancel = function cancelWithHandledFinished(
  this: Animation
) {
  this.finished.catch(() => undefined);
  cancel.call(this);
};

// happy-dom runs every 0 ms timeout of a window through one shared timer
// (BrowserWindow#zeroDelayTimeout), created by the first 0 ms timeout and
// cleared only when it fires. Opened under Bun's fake timers, that shared
// timer is a fake one, and `jest.useRealTimers()` drops the fake timers still
// pending, so the batch never fires and every later 0 ms timeout in the
// window joins it and waits forever. Motion's one-time linear() easing probe
// opens such a batch (a zero-length `element.animate`), and
// TextEditorFlowNode.syncClaims hung from its second test on.
//
// A batch opened under fake timers gets a marker timeout as its first entry,
// and the marker clears `fakeBatchPending` when the batch fires. A switch to
// real timers while it is still pending leaves the batch stranded for good;
// from then on a 0 ms timeout takes happy-dom's one-timer path with a 1 ms
// delay, which Bun runs at the same time as 0 ms. Until a strand, batching
// under fake timers is untouched: tests time their fake clocks against it.
// After one, the window batches no 0 ms timeout again, real or fake: each
// fires at the same time as before, but in the order set alongside 1 ms
// timers rather than together with its batch. If a real-timer batch is still
// open when fake timers start, the marker joins it and clears when it fires;
// that batch is live, so nothing is stranded. Flushing at the
// switch does not work: Bun's `advanceTimersByTime(0)` moves the clock 1 ms
// and fires timers due then. The registrator copies the window's bound
// setTimeout onto globalThis, while nodes and animations call it on the
// window object, which only a node's internal `window` symbol reaches; both
// share one batch and both are wrapped. Seen with happy-dom 20.14.5 and Bun
// 1.4.2; no upstream fix is known. scripts/happydom.test.ts guards it.
let fakeBatchPending = false;
let batchStranded = false;
const { useRealTimers } = jest;
jest.useRealTimers = function useRealTimersMarkingStrandedBatch() {
  if (fakeBatchPending && jest.isFakeTimers()) {
    batchStranded = true;
  }
  return useRealTimers.call(jest);
};
const probeNode = document.createElement("div");
const windowSymbol = Object.getOwnPropertySymbols(probeNode).find(
  (symbol) => symbol.description === "window"
);
const happyWindow =
  windowSymbol === undefined ? undefined : Reflect.get(probeNode, windowSymbol);
if (!(happyWindow instanceof Object)) {
  throw new Error("happydom.ts: happy-dom's window object was not found");
}
for (const owner of [globalThis, happyWindow]) {
  const setTimeoutOnWindow: unknown = Reflect.get(owner, "setTimeout");
  if (typeof setTimeoutOnWindow !== "function") {
    throw new Error("happydom.ts: the window has no setTimeout to wrap");
  }
  Object.defineProperty(owner, "setTimeout", {
    configurable: true,
    writable: true,
    value(callback: unknown, delay?: unknown, ...args: unknown[]): unknown {
      if (!delay) {
        if (batchStranded) {
          return Reflect.apply(setTimeoutOnWindow, owner, [
            callback,
            1,
            ...args,
          ]);
        }
        if (!fakeBatchPending && jest.isFakeTimers()) {
          fakeBatchPending = true;
          Reflect.apply(setTimeoutOnWindow, owner, [
            () => {
              fakeBatchPending = false;
            },
            0,
          ]);
        }
      }
      return Reflect.apply(setTimeoutOnWindow, owner, [
        callback,
        delay,
        ...args,
      ]);
    },
  });
}

// Bun builds an expect() failure message by printing the received value in
// full, and a happy-dom node reaches its window, its document and every other
// node: one failed `expect(element).toBeNull()` built a ~90 MB message in
// ~1.5 s on an idle machine. A waitFor polling such an assertion stalled for
// seconds per check (CanvasDrawer's delete confirmation took 7.7 s alone) and
// timed out under `--parallel` load. Bun's printer honors Node's inspect
// hook, so a node prints as the start of its markup instead.
const INSPECTED_MARKUP_LENGTH = 300;
Object.defineProperty(
  Node.prototype,
  Symbol.for("nodejs.util.inspect.custom"),
  {
    configurable: true,
    value(this: Node): string {
      const markup =
        this instanceof Element
          ? this.outerHTML
          : `${this.nodeName} ${JSON.stringify(this.textContent ?? "")}`;
      return markup.length > INSPECTED_MARKUP_LENGTH
        ? `${markup.slice(0, INSPECTED_MARKUP_LENGTH)}…`
        : markup;
    },
  }
);

// Make TanStack Query use microtasks instead of setTimeout(0) so that
// React's `act()` can fully flush async state updates in tests.
notifyManager.setScheduler((cb) => Promise.resolve().then(cb));
