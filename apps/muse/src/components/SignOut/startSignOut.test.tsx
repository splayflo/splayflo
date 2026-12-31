import { expect, test } from "bun:test";
import { Toaster, toast } from "@splayflo/uikit";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import type { MuseSignOut } from "@/signOut/types";
import { startSignOut } from "./startSignOut";

test("Retry checks unsaved work again after Leave anyway and a failed sign-out", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const attempts: boolean[] = [];
  let saved = false;
  let sent = 0;
  const start: MuseSignOut["start"] = async (options) => {
    const skip = options?.skipSave === true;
    attempts.push(skip);
    if (!(saved || skip)) {
      return { end: "unsaved", cancelFailed: false };
    }
    sent++;
    return { end: sent === 1 ? "failed" : "left", cancelFailed: false };
  };

  async function action(label: string) {
    const deadline = performance.now() + 2000;
    while (performance.now() < deadline) {
      const buttons = Array.from(host.querySelectorAll("button"));
      const button = buttons.find((item) => item.textContent === label);
      if (
        button &&
        !buttons.some(
          (item) =>
            item.textContent === (label === "Retry" ? "Leave anyway" : "Retry")
        )
      ) {
        return button;
      }
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve())
      );
    }
    throw new Error(`Expected the ${label} action. Saw ${host.textContent}`);
  }

  try {
    flushSync(() => root.render(<Toaster />));
    startSignOut({ start });
    const leave = await action("Leave anyway");
    expect(sent).toBe(0);
    leave.click();
    const retry = await action("Retry");
    expect(sent).toBe(1);
    // The failed attempt has returned the user to an editable canvas.
    retry.click();
    expect(attempts).toEqual([false, true, false]);
    await action("Leave anyway");
    expect(sent).toBe(1);

    saved = true;
    startSignOut({ start });
    expect(attempts).toEqual([false, true, false, false]);
    expect(sent).toBe(2);
  } finally {
    toast.dismiss();
    root.unmount();
    host.remove();
  }
});
