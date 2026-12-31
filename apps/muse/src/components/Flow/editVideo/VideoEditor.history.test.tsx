import { expect, mock, test } from "bun:test";
import { useObjectHistoryBinding } from "@splayflo/flow";
import { MotionProvider } from "@splayflo/uikit";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { VIDEO_EDITOR_SLOT } from "./constants";
import { editVideoSources } from "./fixtures/editVideoSources";
import { VideoEditor } from "./VideoEditor";

test("an owner can undo or redo a recovery while the last frame is dropped", () => {
  const sources = editVideoSources([1]);
  const undo = mock(() => undefined);
  const redo = mock(() => undefined);
  const change = mock(() => undefined);
  const stack = {
    undo,
    redo,
    canUndo: () => true,
    canRedo: () => true,
    subscribe: () => () => undefined,
  };
  function Cut({ readOnly }: { readOnly: boolean }) {
    const history = useObjectHistoryBinding(stack);
    return (
      <MotionProvider reduced>
        <VideoEditor
          audio={{ version: 1, soundtrack: null, effects: [] }}
          clips={[
            {
              edgeId: "wire",
              label: "Shot",
              assetId: "clip",
              edit: { head: 0, tail: 0, points: [] },
            },
          ]}
          getBlob={async () => undefined}
          history={history}
          loop
          onChange={change}
          putBlob={async () => "unused"}
          readOnly={readOnly}
          seamless={false}
          sources={sources}
        />
      </MotionProvider>
    );
  }
  const host = document.createElement("div");
  host.dataset.slot = VIDEO_EDITOR_SLOT;
  document.body.append(host);
  const root = createRoot(host);
  const button = (label: string) => {
    const control = host.querySelector(`button[aria-label="${label}"]`);
    if (!(control instanceof HTMLButtonElement)) {
      throw new Error(`Missing ${label}`);
    }
    return control;
  };
  const shortcut = (shiftKey: boolean) => {
    const event = new KeyboardEvent("keydown", {
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
      key: "z",
      code: "KeyZ",
      shiftKey,
    });
    button("Play edit").dispatchEvent(event);
  };
  try {
    flushSync(() => root.render(<Cut readOnly={false} />));
    expect(host.textContent).toContain("Restore dropped frames");
    expect(button("Add video track").disabled).toBe(true);
    expect(button("Redo edit").disabled).toBe(false);
    expect(button("Undo edit").disabled).toBe(false);
    button("Undo edit").click();
    button("Redo edit").click();
    expect(undo).toHaveBeenCalledTimes(1);
    expect(redo).toHaveBeenCalledTimes(1);
    shortcut(false);
    shortcut(true);
    expect(undo).toHaveBeenCalledTimes(2);
    expect(redo).toHaveBeenCalledTimes(2);

    flushSync(() => root.render(<Cut readOnly />));
    expect(button("Undo edit").disabled).toBe(true);
    expect(button("Redo edit").disabled).toBe(true);
    shortcut(false);
    shortcut(true);
    expect(undo).toHaveBeenCalledTimes(2);
    expect(redo).toHaveBeenCalledTimes(2);
    expect(change).not.toHaveBeenCalled();
  } finally {
    root.unmount();
    host.remove();
  }
});
