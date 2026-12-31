import { expect, test } from "bun:test";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { MediaContractField } from "./MediaContractField";

for (const { key, initial, other } of [
  { key: "aspectRatio", initial: "1:1", other: "16:9" },
  { key: "outputFormat", initial: "png", other: "webp" },
]) {
  test(`${key} records a deliberate choice of the displayed default`, () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const choices: unknown[] = [];
    function render(disabled: boolean) {
      flushSync(() =>
        root.render(
          <MediaContractField
            disabled={disabled}
            domain={{
              type: "string",
              values: [initial, other],
              default: { kind: "value", value: initial },
              allowedOrigins: ["explicit", "operation-default"],
            }}
            modality="image"
            saved={undefined}
            settingKey={key}
            update={(value) => choices.push(value)}
          />
        )
      );
      const options = host.querySelectorAll<HTMLButtonElement>(
        '[role="radiogroup"] button[role="radio"]'
      );
      expect(options.length).toBe(2);
      return options;
    }

    try {
      const [current, alternate] = render(false);
      expect(current.getAttribute("aria-checked")).toBe("true");
      expect(alternate.getAttribute("aria-checked")).toBe("false");
      expect(choices).toEqual([]);
      current.click();
      expect(choices).toEqual([initial]);
      alternate.click();
      expect(choices).toEqual([initial, other]);

      for (const option of render(true)) {
        expect(option.disabled).toBe(true);
        option.click();
      }
      expect(choices).toEqual([initial, other]);
    } finally {
      root.unmount();
      host.remove();
    }
  });
}
