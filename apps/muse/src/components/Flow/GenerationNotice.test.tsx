import { expect, test } from "bun:test";
import { $llmMock } from "@splayflo/uikit";
import { createRef } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { GenerationNotice } from "./GenerationNotice";

function withNotice(
  check: (root: ReturnType<typeof createRoot>, host: HTMLElement) => void
) {
  const before = $llmMock.get();
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    $llmMock.set(false);
    check(root, host);
  } finally {
    root.unmount();
    host.remove();
    $llmMock.set(before);
  }
}

function unexpectedOpen() {
  throw new Error("Opening the model catalog requires an explicit press");
}

test("the disconnected notice opens the catalog without opting into samples", () => {
  withNotice((root, host) => {
    let opened = 0;
    const trigger = createRef<HTMLButtonElement>();
    flushSync(() =>
      root.render(
        <GenerationNotice
          onOpenProviders={() => {
            opened += 1;
          }}
          providerMode="mock-only"
          providerTrigger={trigger}
        />
      )
    );
    const status = () => host.querySelector("output")?.textContent;
    expect(status()).toContain("No AI providers connected");
    expect(status()).toContain("Live generation is unavailable");
    expect($llmMock.get()).toBe(false);
    const action = host.querySelector("button");
    if (!action) {
      throw new Error("Missing model catalog button");
    }
    expect(action.textContent).toBe("Models & providers");
    expect(action.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.current).toBe(action);
    expect(opened).toBe(0);
    flushSync(() => action.click());
    expect(opened).toBe(1);
    expect($llmMock.get()).toBe(false);

    flushSync(() => $llmMock.set(true));
    expect(status()).toContain("sample results only");
    expect(host.querySelectorAll("output")).toHaveLength(1);
    expect(host.querySelector("button")).toBe(action);

    flushSync(() => $llmMock.set(false));
    expect(status()).toContain("Live generation is unavailable");
  });
});

test("the focus target follows a rebuilt notice and clears on a recovery action", () => {
  withNotice((root, host) => {
    const trigger = createRef<HTMLButtonElement>();
    function draw(key: string, mode: "mock-only" | "unknown") {
      flushSync(() =>
        root.render(
          <GenerationNotice
            key={key}
            onOpenProviders={unexpectedOpen}
            providerMode={mode}
            providerTrigger={trigger}
          />
        )
      );
    }
    draw("first", "mock-only");
    const initial = trigger.current;
    expect(initial).not.toBeNull();
    draw("replacement", "mock-only");
    expect(initial?.isConnected).toBe(false);
    expect(trigger.current?.isConnected).toBe(true);
    expect(trigger.current).toBe(host.querySelector("button"));
    draw("replacement", "unknown");
    expect(host.querySelector("button")?.textContent).toBe("Refresh models");
    expect(trigger.current).toBeNull();
  });
});

test("a failed catalog offers recovery without claiming the server has no provider", () => {
  withNotice((root, host) => {
    flushSync(() =>
      root.render(
        <GenerationNotice
          inline
          onOpenProviders={unexpectedOpen}
          providerMode="unknown"
          providerTrigger={createRef<HTMLButtonElement>()}
        />
      )
    );
    expect(host.textContent).toContain("Couldn’t load the model list");
    expect(host.textContent).not.toContain("No AI providers");
    expect(host.querySelector("button")?.textContent).toBe("Refresh models");
    expect(host.querySelector("button")?.hasAttribute("aria-haspopup")).toBe(
      false
    );
    flushSync(() =>
      root.render(
        <GenerationNotice
          inline
          onOpenProviders={unexpectedOpen}
          providerMode="unconfigured"
          providerTrigger={createRef<HTMLButtonElement>()}
        />
      )
    );
    expect(host.textContent).toContain("No AI providers connected");
    expect(host.querySelector("button")?.textContent).toBe(
      "Models & providers"
    );
  });
});

test("an older or configured server keeps the existing browser mock indicator", () => {
  withNotice((root, host) => {
    flushSync(() =>
      root.render(
        <GenerationNotice
          onOpenProviders={unexpectedOpen}
          providerMode={undefined}
          providerTrigger={createRef<HTMLButtonElement>()}
        />
      )
    );
    expect(host.textContent).toBe("");
    flushSync(() =>
      root.render(
        <GenerationNotice
          onOpenProviders={unexpectedOpen}
          providerMode="configured"
          providerTrigger={createRef<HTMLButtonElement>()}
        />
      )
    );
    expect(host.textContent).toBe("");
    flushSync(() => $llmMock.set(true));
    expect(host.textContent).toContain("Mock LLM is on");
    expect(host.textContent).not.toContain("No AI providers");
  });
});
