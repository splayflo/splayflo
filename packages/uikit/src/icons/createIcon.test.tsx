import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { createIcon } from "./createIcon";
import { Check, Plus } from "./index";

test("the button names its icon, which follows the button's size and color", () => {
  const root = document.createElement("div");
  root.innerHTML = renderToStaticMarkup(
    <button aria-label="Add" type="button">
      <Plus size={16} strokeWidth={1.5} />
    </button>
  );
  const icon = root.querySelector("svg");
  expect(icon?.getAttribute("width")).toBe("16");
  expect(icon?.getAttribute("height")).toBe("16");
  expect(icon?.getAttribute("stroke")).toBe("currentColor");
  expect(icon?.getAttribute("stroke-width")).toBe("1.5");
  expect(icon?.getAttribute("aria-hidden")).toBe("true");
  expect(icon?.querySelector("path")?.getAttribute("d")).toBeTruthy();
});

test("labeled icons expose the provided name and preserve native SVG props", () => {
  const Mark = createIcon("M3 9h12");
  const root = document.createElement("div");
  root.innerHTML = renderToStaticMarkup(
    <>
      <Mark aria-label="Line" className="accent" size="1em" />
      <Check aria-labelledby="status" />
    </>
  );
  const icons = Array.from(root.querySelectorAll("svg"));
  expect(icons).toHaveLength(2);
  for (const icon of icons) {
    expect(icon.getAttribute("role")).toBe("img");
    expect(icon.hasAttribute("aria-hidden")).toBe(false);
  }
  expect(icons[0]?.getAttribute("aria-label")).toBe("Line");
  expect(icons[0]?.getAttribute("width")).toBe("1em");
  expect(icons[0]?.getAttribute("class")).toBe("accent");
  expect(icons[0]?.querySelector("path")?.getAttribute("d")).toBe("M3 9h12");
  expect(icons[1]?.getAttribute("aria-labelledby")).toBe("status");
});
