import type { ReactFlowInstance } from "@xyflow/react";
import { flushSync } from "react-dom";

/** Open the producer's prompt rows and center the same row shown in Select. */
export async function focusSelectSource(
  flow: ReactFlowInstance,
  card: HTMLElement | null,
  sourceId: string,
  duration: number,
  promptKey?: string
): Promise<void> {
  const wrapper = Array.from(
    card
      ?.closest(".react-flow")
      ?.querySelectorAll<HTMLElement>(".react-flow__node") ?? []
  ).find((node) => node.dataset.id === sourceId);
  if (!(wrapper && promptKey)) {
    await flow.fitView({ nodes: [{ id: sourceId }], maxZoom: 1, duration });
    return;
  }
  const row = () =>
    Array.from(
      wrapper.querySelectorAll<HTMLButtonElement>("[data-sequence-prompt-key]")
    ).find((element) => element.dataset.sequencePromptKey === promptKey);
  const trigger = wrapper.querySelector<HTMLButtonElement>(
    "button[data-sequence-prompt-disclosure]"
  );
  if (trigger?.getAttribute("aria-expanded") === "false") {
    flushSync(() => trigger.click());
  }
  const target = row();
  if (!target) {
    await flow.fitView({ nodes: [{ id: sourceId }], maxZoom: 1, duration });
    return;
  }
  if (target.getAttribute("aria-expanded") === "false") {
    flushSync(() => target.click());
  }
  // Whole-field reveals temporarily make their content inert while moving.
  // Measure and focus once the producer has finished laying out this row.
  await new Promise((resolve) => requestAnimationFrame(resolve));
  while (
    target.isConnected &&
    target.closest('[data-slot="expand-block"][inert]')
  ) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
  if (
    !target.isConnected ||
    trigger?.getAttribute("aria-expanded") === "false"
  ) {
    return;
  }
  target.focus({ preventScroll: true });
  const bounds = target.getBoundingClientRect();
  const center = flow.screenToFlowPosition({
    x: bounds.left + bounds.width / 2,
    y: bounds.top + bounds.height / 2,
  });
  await flow.setCenter(center.x, center.y, { zoom: 1, duration });
}
